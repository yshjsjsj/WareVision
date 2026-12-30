"""单仓库的业务规则和 SQLite 事务。所有时间均使用毫秒。"""
import math
import re
import sqlite3
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

DURATION = 14_000
CST = timezone(timedelta(hours=8))
GOODS = ('伺服电机', '工业传感器', '精密轴承', '控制模块', '气动阀组', '减速齿轮')


class Rejected(Exception):
    """只向客户端返回可读的业务校验信息。"""
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def initial_slots():
    """与浏览器离线模式的初始数据一致，每种物料一托一位。"""
    for z, zone in enumerate('ABCD'):
        for col in range(1, 13):
            for level in range(1, 5):
                empty = (col*3 + level + z*2 + col//4) % 4 == 3
                name = '' if empty else GOODS[(col + level + z*3) % len(GOODS)]
                qty = 0 if empty else 4 + 2*((col*5 + z + level) % 11)
                yield f'{zone}-{col:02}-{level:02}', zone, col, level, name, qty


def elapsed(row, now):
    if row['paused']:
        return row['elapsed_ms']
    return min(DURATION, row['elapsed_ms'] + max(0, now-row['anchor_ms']) * row['speed'])


def public_task(row):
    keys = ('id', 'type', 'slot', 'name', 'qty', 'destination', 'actor')
    return {**{key: row[key] for key in keys}, 'started': row['started_ms'],
            'time': row['finished_ms']}


def migrate(db):
    """SQLite 旧表的类型约束不含移库，重建及复制放在同一个事务内。"""
    columns = [r['name'] for r in db.execute('PRAGMA table_info(tasks)')]
    old = 'number id type slot name qty forklift started_ms anchor_ms elapsed_ms speed paused finished_ms'.split()
    if columns == old:
        sql = Path(__file__).with_name('schema.sql').read_text(encoding='utf-8')
        db.execute('ALTER TABLE tasks RENAME TO tasks_v04')
        db.execute('DROP INDEX IF EXISTS one_active_task')
        db.execute('DROP INDEX IF EXISTS tasks_by_slot')
        for stmt in sql[sql.index('CREATE TABLE IF NOT EXISTS tasks'):sql.index('-- 凭证')].split(';'):
            if stmt.strip():
                db.execute(stmt)
        fields = ','.join(old)
        db.execute(f'INSERT INTO tasks({fields}) SELECT {fields} FROM tasks_v04')
        db.execute('DROP TABLE tasks_v04')
    elif columns != old+['destination','actor']:
        raise RuntimeError('不认识的任务表，请使用 V0.4 备份或此系列版本的副本')
    if db.execute('PRAGMA foreign_key_check').fetchone():
        raise RuntimeError('库位引用异常，请检查备份')
    names = list(GOODS)
    extra = db.execute("SELECT name FROM slots WHERE qty>0 UNION SELECT name FROM tasks ORDER BY name")
    names.extend(r[0] for r in extra if r[0] not in GOODS)
    for i,name in enumerate(names,1):
        if not db.execute('SELECT 1 FROM products WHERE name=?',(name,)).fetchone():
            code = f'WV-{i:04}'
            while db.execute('SELECT 1 FROM products WHERE code=?',(code,)).fetchone():
                i += 1
                code = f'WV-{i:04}'
            db.execute('INSERT INTO products VALUES(?,?,?,?,?)',
                       (name,code,'工业零件' if name in GOODS else '旧版导入',0,1919808))


def product(db,data):
    name = data.get('name')
    code = data.get('code')
    category = data.get('category')
    low,high = data.get('low'),data.get('high')
    if not all(isinstance(v,str) and 1<=len(v.strip())<=24 and v.isprintable() for v in (name,category)):
        raise Rejected('名称和类别限 1 至 24 个可显示字符')
    if not isinstance(code,str) or not re.fullmatch('[A-Za-z0-9_-]{1,24}',code):
        raise Rejected('编码限 1 至 24 位字母、数字、下划线、短横线')
    if not (type(low) is type(high) is int and 0<=low<=high<=1919808):
        raise Rejected('请检查预警上下限，需为 0 至 1919808 的整数且下限不高于上限')
    name,code,category = name.strip(),code.upper(),category.strip()
    existing = db.execute('SELECT * FROM products WHERE name=?',(name,)).fetchone()
    if data.get('editing') is True:
        if not existing or existing['code'] != code:
            raise Rejected('商品编码与名称不匹配',409)
        db.execute('UPDATE products SET category=?,low=?,high=? WHERE name=?',(category,low,high,name))
    else:
        if existing or db.execute('SELECT 1 FROM products WHERE code=?',(code,)).fetchone():
            raise Rejected('名称或编码已存在',409)
        db.execute('INSERT INTO products VALUES(?,?,?,?,?)',(name,code,category,low,high))
    return f'{code} · {name} · {low}–{high}'


class Warehouse:
    def __init__(self, path, clock=None):
        self.path = Path(path)
        self.path.parent.mkdir(exist_ok=True, parents=True)
        self.clock = clock or (lambda: time.time_ns() // 1_000_000)
        # 本进程的所有请求共用锁，写入还会经过 SQLite 的事务和约束。
        self.lock = threading.RLock()
        self.instance = uuid.uuid4().hex
        with self.lock:
            db = self.connect()
            try:
                db.execute('PRAGMA journal_mode=WAL')
                db.executescript(Path(__file__).with_name('schema.sql').read_text(encoding='utf-8'))
                db.execute('BEGIN IMMEDIATE')
                if not db.execute('SELECT 1 FROM warehouse').fetchone():
                    db.execute('INSERT INTO warehouse VALUES(1, 0, 18)')
                    db.executemany('INSERT INTO slots VALUES(?,?,?,?,?,?)', initial_slots())
                if db.execute('SELECT count(*) FROM slots').fetchone()[0] != 192:
                    raise RuntimeError('库位数据不完整，请检查数据库或还原备份')
                migrate(db)
                db.commit()
            finally:
                db.close()
        self.tick()

    def connect(self):
        db = sqlite3.connect(str(self.path), isolation_level=None, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        return db

    @contextmanager
    def transaction(self):
        with self.lock:
            db = self.connect()
            try:
                db.execute('BEGIN IMMEDIATE')
                yield db
                db.commit()
            except Exception:
                db.rollback()
                raise
            finally:
                db.close()

    @staticmethod
    def active(db):
        return db.execute('SELECT * FROM tasks WHERE finished_ms IS NULL').fetchone()

    def version(self, db):
        n = db.execute('SELECT version FROM warehouse WHERE id=1').fetchone()[0]
        return f'{self.instance}:{n}'

    @staticmethod
    def bump(db):
        db.execute('UPDATE warehouse SET version=version+1 WHERE id=1')

    def settle(self, db, now):
        """到达终点才记账。库存更新与任务完成要么都成功，要么都回滚。"""
        t = self.active(db)
        if not t or elapsed(t, now) < DURATION:
            return
        if t['type'] == '入库':
            cur = db.execute('UPDATE slots SET name=?,qty=? WHERE id=? AND qty=0',
                             (t['name'], t['qty'], t['slot']))
        else:
            cur = db.execute("UPDATE slots SET name='',qty=0 WHERE id=? AND name=? AND qty=?",
                             (t['slot'], t['name'], t['qty']))
        if cur.rowcount != 1:
            raise RuntimeError('搬运期间库位内容异常，已回滚本次记账')
        if t['type']=='移库':
            cur = db.execute('UPDATE slots SET name=?,qty=? WHERE id=? AND qty=0',
                             (t['name'], t['qty'], t['destination']))
            if cur.rowcount != 1:
                raise RuntimeError('移库目标已占用，已回滚源库位变更')
        finish = t['anchor_ms'] + math.ceil((DURATION - t['elapsed_ms']) / t['speed'])
        db.execute('UPDATE tasks SET finished_ms=?,elapsed_ms=?,paused=0 WHERE number=?',
                   (finish, DURATION, t['number']))
        self.bump(db)

    def tick(self):
        """定时检查任务，也负责补结算服务重启前已到期的任务。"""
        with self.transaction() as db:
            now = self.clock()
            self.settle(db, now)
            t = self.active(db)
            if t and not t['paused']:
                return max(.01, (DURATION - elapsed(t, now)) / (1000*t['speed']))
            return None

    def snapshot(self, db, now, since=None, after=None):
        version = self.version(db)
        t = self.active(db)
        out = dict(version=version, elapsed=elapsed(t, now) if t else 0,
                   speed=t['speed'] if t else 1, paused=bool(t and t['paused']),
                   duration=DURATION, now=now)
        if since != version:
            out['products'] = [dict(r) for r in db.execute('SELECT * FROM products ORDER BY code')]
            out['slots'] = [dict(s) for s in db.execute('SELECT * FROM slots ORDER BY id')]
            # 仅追加已完成流水。检查服务实例和锚点，避免在重启后把不同数据库的记录混合。
            anchor = None
            if (isinstance(after,str) and isinstance(since,str)
                    and since.startswith(self.instance+':')):
                anchor = db.execute('SELECT number FROM tasks WHERE id=? AND finished_ms IS NOT NULL',
                                    (after,)).fetchone()
            if anchor:
                out['after'] = after
                rows = db.execute('SELECT * FROM tasks WHERE finished_ms IS NOT NULL '
                                  'AND number>? ORDER BY number DESC',(anchor[0],))
            else:
                rows = db.execute('SELECT * FROM tasks WHERE finished_ms IS NOT NULL ORDER BY number DESC')
            out['history'] = [public_task(r) for r in rows]
            out['active'] = public_task(t) if t else None
            out['serial'] = db.execute('SELECT next_number FROM warehouse').fetchone()[0]
        return out

    def state(self, since=None, after=None):
        with self.transaction() as db:
            now = self.clock()
            self.settle(db, now)
            return self.snapshot(db, now, since, after)

    def command(self, data, actor='本机'):
        if not isinstance(data, dict):
            raise Rejected('请求格式无效')
        # 即便本次指令已过期，之前到期的搬运也应独立完成。
        with self.lock:
            self.tick()
            with self.transaction() as db:
                now = self.clock()
                if data.get('version') != self.version(db):
                    raise Rejected('仓库已更新，请核对最新状态后再操作', 409)
                t = self.active(db)
                if data.get('action')=='product':
                    detail = product(db,data)
                    db.execute('INSERT INTO audit(at_ms,actor,event,detail) VALUES(?,?,?,?)',
                               (now,actor,'维护商品',detail))
                    self.bump(db)
                    return self.snapshot(db,now,data['version'],data.get('after'))
                if data.get('action') == 'start':
                    if t:
                        raise Rejected('叉车正在作业，请等待当前任务完成', 409)
                    self.start(db, data, now, actor)
                else:
                    if not t or data.get('id') != t['id'] or elapsed(t, now) == DURATION:
                        raise Rejected('该任务已变化，请刷新后再试', 409)
                    self.control(db, t, data, now)
                job = self.active(db)
                event = {'start':job['type'],'pause':'暂停','resume':'继续','speed':'调速'}[data['action']]
                db.execute('INSERT INTO audit(at_ms,actor,event,detail) VALUES(?,?,?,?)',
                           (now,actor,event,job['id']+' · '+job['slot']))
                self.bump(db)
                return self.snapshot(db,now,data['version'],data.get('after'))

    @staticmethod
    def start(db, data, now, actor):
        slot, kind = data.get('slot'), data.get('type')
        if not isinstance(slot, str) or kind not in ('入库','出库','移库'):
            raise Rejected('请选择有效库位和任务类型')
        s = db.execute('SELECT * FROM slots WHERE id=?', (slot,)).fetchone()
        if not s:
            raise Rejected('库位不存在')
        destination = None
        if kind == '移库':
            destination = data.get('destination')
            if not isinstance(destination,str) or slot == destination:
                raise Rejected('请选择另一个目标库位')
            if not db.execute('SELECT 1 FROM slots WHERE id=? AND qty=0',(destination,)).fetchone():
                raise Rejected('目标库位不存在或已占用',409)
        if kind == '入库':
            if s['qty']:
                raise Rejected('目标库位已有货物', 409)
            name, qty = data.get('name'), data.get('qty')
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 24 or re.search(r'[\x00-\x1f\x7f\ud800-\udfff]',name):
                raise Rejected('商品名称应为 1 至 24 个可显示字符')
            name = name.strip()
            if not db.execute('SELECT 1 FROM products WHERE name=?',(name,)).fetchone():
                raise Rejected('请先由管理员建立商品档案')
            if type(qty) is not int or not 1 <= qty <= 9999:
                raise Rejected('数量应为 1 至 9999 的整数')
        else:
            if not s['qty']:
                raise Rejected('空库位无法出库', 409)
            # 整托出库使用库中真实数量，不采信界面提交的数量。
            name, qty = s['name'], s['qty']
        serial = db.execute('SELECT next_number FROM warehouse').fetchone()[0]
        year = datetime.fromtimestamp(now/1000, CST).year
        ident = {'入库':'RK','出库':'CK','移库':'YK'}[kind] + f'-{year}-{serial:03}'
        db.execute('''INSERT INTO tasks(number,id,type,slot,name,qty,started_ms,anchor_ms,destination,actor)
                      VALUES(?,?,?,?,?,?,?,?,?,?)''', (serial,ident,kind,slot,name,qty,now,now,destination,actor))
        db.execute('UPDATE warehouse SET next_number=next_number+1 WHERE id=1')

    @staticmethod
    def control(db, t, data, now):
        op = data.get('action')
        paused, speed = t['paused'], t['speed']
        if op in ('pause','resume'):
            paused = int(op == 'pause')
        elif op == 'speed' and type(data.get('speed')) is int and data['speed'] in (1, 2):
            speed = data['speed']
        else:
            raise Rejected('无效的任务控制指令')
        db.execute('UPDATE tasks SET elapsed_ms=?,anchor_ms=?,paused=?,speed=? WHERE number=?',
                   (elapsed(t, now),now,paused,speed,t['number']))

    def backup(self, filename):
        """用 SQLite 自带的备份接口输出一致的独立文件，避免直接复制 WAL 数据库。"""
        with self.lock:
            self.tick()
            source = self.connect()
            try:
                target = sqlite3.connect(str(filename))
                try:
                    source.backup(target)
                    target.execute('PRAGMA journal_mode=DELETE')
                finally:
                    target.close()
            finally:
                source.close()
