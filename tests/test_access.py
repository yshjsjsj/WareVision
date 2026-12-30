import json
import sys
from pathlib import Path
import unittest
import tempfile
import threading
from http.client import HTTPConnection

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from server import HTTPApp


class Roles(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = HTTPApp(Path(tmp.name)/'test.sqlite3',0)
        threading.Thread(target=self.app.serve_forever,kwargs={'poll_interval':.03},daemon=True).start()
        self.addCleanup(self.app.server_close)
        self.addCleanup(self.app.shutdown)
        self.credentials = dict(username='admin',password='test-only-12345')
        self.root = self.call('setup',self.credentials)[1]

    def call(self,path,data=None,token='',code=200):
        conn = HTTPConnection('127.0.0.1',self.app.server_port,timeout=5)
        conn.request('GET' if data is None else 'POST','/api/'+path,
                     json.dumps(data) if data is not None else None,
                     {'X-WareVision':'1','Cookie':token,'Content-Type':'application/json'})
        res = conn.getresponse()
        out = res.read()
        conn.close()
        self.assertEqual(res.status,code,out[:100])
        return json.loads(out), res.getheader('Set-Cookie','').split(';')[0]

    def add(self,role):
        cred = dict(username='成员',password='user-only-12345')
        self.call('accounts',dict(cred,op='create',role=role),self.root)
        return self.call('login',cred)[1]

    def test_setup_once(self):
        self.assertFalse(self.call('status')[0]['setup'])
        self.call('setup',self.credentials,code=409)
        self.call('login',dict(self.credentials,password='incorrect-password'),code=401)
        self.call('accounts',dict(username='admin',op='disable'),self.root,400)
        self.assertNotIn('password',str(self.call('accounts',token=self.root)[0]))

    def test_desktop_cards(self):
        import secrets
        device = secrets.token_urlsafe(32)
        self.app.access.remember(device,'admin')
        frag = self.app.desktop_fragment(device)
        self.assertEqual(self.call('cards')[0]['cards'],[])
        self.call('quick',dict(username='admin'),code=401)
        self.call('pair',dict(code='invalid'),code=403)
        pair = dict(code=frag.split('=')[1])
        cookie = self.call('pair',pair)[1]
        self.call('pair',pair,code=403)
        self.assertEqual(self.call('cards',token=cookie)[0]['cards'],[dict(username='admin',role='管理员')])
        self.assertEqual(self.call('quick',dict(username='admin'),cookie)[0]['role'],'管理员')
        self.call('cards',dict(username='admin'),cookie)
        self.call('quick',dict(username='admin'),cookie,401)

    def test_card_revocation(self):
        import secrets
        self.add('操作员')
        key=secrets.token_urlsafe(32)
        who=dict(username='成员')
        for op in ['role','reset','disable']:
            self.app.access.remember(key,'成员')
            self.call('accounts',dict(who,op=op,role='访客',password='changed-password'),self.root)
            self.assertFalse(self.app.access.cards(key))
        self.call('accounts',dict(who,op='enable'),self.root)
        self.assertFalse(self.app.access.cards(key))
        self.app.access.remember(key,'admin')
        self.call('password',dict(current=self.credentials['password'],password='changed-password'),self.root)
        self.assertFalse(self.app.access.cards(key))

    def test_manual_remember(self):
        account=self.credentials['username']
        self.call('login',dict(self.credentials,remember=True))
        with self.app.store.transaction() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM quick_logins').fetchone()[0],1)
            db.execute('UPDATE quick_logins SET expires=1')
        self.call('login',dict(self.credentials,remember=True))
        with self.app.store.transaction() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM quick_logins WHERE expires=1').fetchone()[0],0)

    def test_guest(self):
        cookie = self.add('访客')
        self.call('state',token=cookie)
        self.call('command',{'action':'start','role':'管理员'},cookie,403)
        self.call('accounts',token=cookie,code=403)
        self.call('backup',token=cookie,code=403)

    def test_operator(self):
        cookie = self.add('操作员')
        version = self.call('state',token=cookie)[0]['version']
        cmd = dict(action='start',slot='A-03-02',name='精密轴承',qty=10,type='入库',version=version)
        self.call('command',cmd,cookie,201)
        self.call('command',dict(action='product'),cookie,403)
        self.call('accounts',{},cookie,403)
        self.call('backup',token=cookie,code=403)
        self.assertEqual(self.call('accounts',token=self.root)[0]['audit'][0]['actor'],'成员')

    def test_revoke_and_expiry(self):
        cookie = self.add('操作员')
        self.call('accounts',dict(username='成员',op='disable'),self.root)
        self.call('state',token=cookie,code=401)
        self.app.access.sessions[self.root.split('=')[1]]['expires'] = 0
        self.call('state',token=self.root,code=401)

    def test_password_and_logout(self):
        self.call('password',dict(current=self.credentials['password'],password='new-only-12345'),self.root)
        self.call('state',token=self.root,code=401)
        self.call('login',self.credentials,code=401)
        root = self.call('login',dict(self.credentials,password='new-only-12345'))[1]
        self.call('logout',{},root)
        self.call('state',token=root,code=401)

    def test_old_tab_cannot_write_as_new_user(self):
        conn = HTTPConnection('127.0.0.1', self.app.server_port,timeout=5)
        conn.request('GET','/api/state',headers={'X-WareVision':'1','Cookie':self.root,'X-Account':'someone-else'})
        r=conn.getresponse()
        self.assertEqual(r.status,401)
        r.read()
        conn.close()

    def test_permissions_change(self):
        token=self.add('访客')
        self.call('accounts',dict(op='role',username='成员',role='操作员'),self.root)
        self.call('state',token=token,code=401)
        credentials=dict(username='成员',password='user-only-12345')
        user,token=self.call('login',credentials)
        self.assertEqual(user['role'],'操作员')
        self.call('accounts',dict(op='reset',username='成员',password='new-only-54321'),self.root)
        self.call('state',token=token,code=401)
        self.call('login',credentials,code=401)
        self.call('login',dict(credentials,password='new-only-54321'))
