"""单进程会话与角色权限。会话只留在内存，重启后重新登录。"""
import hashlib
import re
import secrets
import time
from collections import deque
from warehouse import Rejected

ADMIN = '管理员'
ROLES = (ADMIN, '操作员', '访客')
REMEMBER_SECONDS = 90 * 86400


def device_hash(key):
    if isinstance(key, str) and re.fullmatch(r'[A-Za-z0-9_-]{43}', key):
        return hashlib.sha256(key.encode('ascii')).hexdigest()
    return None


def password_hash(value, salt=None):
    if not isinstance(value, str) or not 10 <= len(value) <= 128 or not value.strip():
        raise Rejected('密码长度应为 10 至 128 位，不能全为空白')
    salt = salt or secrets.token_hex(16)
    try:
        raw = value.encode('utf8')
    except UnicodeError:
        raise Rejected('密码含无效字符')
    key = hashlib.pbkdf2_hmac('sha256', raw, bytes.fromhex(salt), 600000)
    return salt + '$' + key.hex()


def matches(value, digest):
    try:
        return secrets.compare_digest(password_hash(value, digest.split('$')[0]), digest)
    except Rejected:
        return False


def account_name(value):
    if not isinstance(value, str) or not re.fullmatch(r'[a-zA-Z0-9_\-\u4e00-\u9fff]{2,24}', value):
        raise Rejected('账号限 2 至 24 位中文、字母、数字、下划线或短横线')
    return value


def log(db, actor, event, detail=''):
    db.execute('INSERT INTO audit(at_ms,actor,event,detail) VALUES(?,?,?,?)',
               (time.time_ns()//1000000, actor, event, detail))


class Access:
    def __init__(self, store):
        self.store = store
        self.sessions = {}
        self.failures = deque()

    def status(self):
        with self.store.transaction() as db:
            return {'setup': not db.execute('SELECT 1 FROM users').fetchone()}

    def authorize(self, token, write=False, admin=False, expected=None):
        session = self.sessions.get(token)
        if not session or session['expires'] <= time.monotonic() or (
                expected is not None and session['username'] != expected):
            raise Rejected('会话已过期或账号已切换，请重新登录', 401)
        if (admin and session['role'] != ADMIN) or (write and session['role'] == '访客'):
            raise Rejected('当前角色无此权限', 403)
        return {k:session[k] for k in ('username','role')}

    def revoke(self, name):
        self.sessions = {k:s for k,s in self.sessions.items() if s['username'] != name}

    def login(self, data, setup=False, old_token=None):
        name = account_name(data.get('username'))
        password = data.get('password')
        now = time.monotonic()
        while self.failures and self.failures[0] < now-60:
            self.failures.popleft()
        if len(self.failures) >= 12:
            raise Rejected('尝试次数较多，请稍后再试', 429)
        with self.store.transaction() as db:
            if setup:
                if db.execute('SELECT 1 FROM users').fetchone():
                    raise Rejected('管理员已初始化，请直接登录',409)
                db.execute('INSERT INTO users VALUES(?,?,?,1)',(name,password_hash(password),ADMIN))
                log(db,name,'初始化管理员')
            row = db.execute('SELECT * FROM users WHERE username=?',(name,)).fetchone()
            if not row or not row['enabled'] or (not setup and not matches(password,row['password_hash'])):
                self.failures.append(now)
                raise Rejected('账号或密码不正确，或账号已停用',401)
            log(db,name,'登录')
        return self.issue(name, row['role'], old_token)

    def issue(self, name, role, old_token):
        now = time.monotonic()
        self.sessions.pop(old_token, None)
        self.sessions = {k:s for k,s in self.sessions.items() if s['expires'] > now}
        token = secrets.token_urlsafe(32)
        self.sessions[token] = dict(username=name, role=role, expires=now+28800)
        return token

    def remember(self, key, name):
        with self.store.transaction() as db:
            db.execute('DELETE FROM quick_logins WHERE expires<=?',(int(time.time()),))
            db.execute('INSERT OR REPLACE INTO quick_logins VALUES(?,?,?)',
                       (device_hash(key),name,int(time.time())+REMEMBER_SECONDS))

    def cards(self, key):
        if not device_hash(key):
            return []
        with self.store.transaction() as db:
            return [dict(r) for r in db.execute(
                'SELECT username,role FROM quick_logins JOIN users USING(username) '
                'WHERE device=? AND expires>? AND enabled=1 ORDER BY '
                "CASE role WHEN '管理员' THEN 1 WHEN '操作员' THEN 2 ELSE 3 END,username",
                (device_hash(key),int(time.time())))]

    def forget(self, key, username):
        with self.store.transaction() as db:
            db.execute('DELETE FROM quick_logins WHERE device=? AND username=?',
                       (device_hash(key),account_name(username)))

    def quick_login(self, key, username, old_token):
        name = account_name(username)
        with self.store.transaction() as db:
            row = db.execute('SELECT role FROM quick_logins JOIN users USING(username) '
                             'WHERE device=? AND username=? AND expires>? AND enabled=1',
                             (device_hash(key),name,int(time.time()))).fetchone()
            if not row:
                raise Rejected('快捷登录已失效，请用密码登录',401)
            log(db,name,'快捷登录')
        return self.issue(name,row['role'],old_token)

    def panel(self):
        with self.store.transaction() as db:
            return dict(users=[dict(r) for r in db.execute(
                'SELECT username,role,enabled FROM users ORDER BY username')],
                audit=[dict(r) for r in db.execute('SELECT * FROM audit ORDER BY seq DESC LIMIT 100')])

    def edit(self, actor, data):
        name = account_name(data.get('username'))
        role, op = data.get('role'), data.get('op')
        if actor == name:
            raise Rejected('当前账号请通过修改密码入口维护')
        with self.store.transaction() as db:
            prior = db.execute('SELECT 1 FROM users WHERE username=?',(name,)).fetchone()
            if op == 'create':
                if prior:
                    raise Rejected('此账号已存在',409)
                if role not in ROLES:
                    raise Rejected('角色无效')
                db.execute('INSERT INTO users VALUES(?,?,?,1)',(name,password_hash(data.get('password')),role))
                event = '创建账号 · '+role
            elif not prior:
                raise Rejected('未找到账号',404)
            elif op in ('enable','disable'):
                db.execute('UPDATE users SET enabled=? WHERE username=?',(int(op=='enable'),name))
                event = '启用账号' if op=='enable' else '停用账号'
            elif op == 'reset':
                db.execute('UPDATE users SET password_hash=? WHERE username=?',
                           (password_hash(data.get('password')),name))
                event = '重置密码'
            elif op == 'role' and role in ROLES:
                db.execute('UPDATE users SET role=? WHERE username=?',(role,name))
                event = '变更角色 · '+role
            else:
                raise Rejected('账号操作无效')
            log(db, actor, event, name)
        self.revoke(name)
        return self.panel()

    def change_password(self,name,data):
        with self.store.transaction() as db:
            digest = db.execute('SELECT password_hash FROM users WHERE username=?',(name,)).fetchone()[0]
            if not matches(data.get('current'),digest):
                raise Rejected('当前密码不正确')
            db.execute('UPDATE users SET password_hash=? WHERE username=?',(password_hash(data.get('password')),name))
            log(db,name,'修改本人密码')
        self.revoke(name)
