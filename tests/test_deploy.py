import unittest
import sys
import threading
import tempfile
import sqlite3
import json
import ssl
import subprocess
import shutil
from http.client import HTTPSConnection,HTTPConnection
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from warehouse import Warehouse
from server import HTTPApp
from backup import rotate,snapshot,check


class Deployment(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir=Path(tmp.name)
        self.path=self.dir/'仓库 数据.sqlite3'
        self.w=Warehouse(self.path)
        self.credentials=dict(username='admin',password='isolated-lab-123')

    def serve(self,**cfg):
        app=HTTPApp(self.path,0,**cfg)
        threading.Thread(target=app.serve_forever,kwargs={'poll_interval':.02},daemon=True).start()
        self.addCleanup(app.server_close)
        self.addCleanup(app.shutdown)
        return app

    def test_proxy(self):
        with self.assertRaises(RuntimeError):
            HTTPApp(self.path,0,public_origin='https://example.org')
        with self.assertRaises(ValueError):
            HTTPApp(self.path,0,public_origin='http://example.org')
        from access import Access
        Access(self.w).login(self.credentials,setup=True)
        server=self.serve(public_origin='https://example.org')
        def post(path,host='example.org',origin='https://example.org'):
            with_connection=HTTPConnection('127.0.0.1',server.server_port,timeout=5)
            with_connection.request('POST','/api/'+path,json.dumps(self.credentials),
                {'Origin':origin,'Host':host,'Content-Type':'application/json','X-WareVision':'1'})
            r=with_connection.getresponse()
            r.read()
            with_connection.close()
            return r
        self.assertEqual(post('setup').status,403)
        self.assertEqual(post('login',host='other.org').status,403)
        self.assertEqual(post('login',origin='http://example.org').status,403)
        r=post('login')
        self.assertEqual(r.status,200)
        self.assertIn('Secure',r.getheader('Set-Cookie'))

    @unittest.skipUnless(shutil.which('openssl'),'需要 OpenSSL 命令生成临时测试证书')
    def test_https(self):
        cert=self.dir/'cert.pem'
        key=self.dir/'key.pem'
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1',
            '-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1,DNS:localhost',
            '-keyout',str(key),'-out',str(cert)],check=True,capture_output=True)
        app=self.serve(cert=cert,key=key)
        ctx=ssl.create_default_context(cafile=str(cert))
        client=HTTPSConnection('127.0.0.1',app.server_port,context=ctx,timeout=8)
        headers={'X-WareVision':'1','Content-Type':'application/json','Origin':f'https://127.0.0.1:{app.server_port}'}
        client.request('POST','/api/setup',json.dumps(self.credentials),headers)
        res=client.getresponse()
        self.assertEqual(res.status,200)
        res.read()
        self.assertIn('Secure',res.getheader('Set-Cookie'))
        headers['Cookie']=res.getheader('Set-Cookie').split(';')[0]
        client.request('GET','/api/state',headers=headers)
        self.assertEqual(len(json.loads(client.getresponse().read())['slots']),192)
        client.close()

    def test_rotation_and_restore(self):
        d=self.dir/'副本'
        d.mkdir()
        other=d/'manual.sqlite3'
        other.touch()
        s=self.w.state()
        task=self.w.command(dict(action='start',type='入库',slot='A-03-02',qty=12,name='伺服电机',version=s['version']))
        self.w.command(dict(action='pause',id=task['active']['id'],version=task['version']))
        for i in range(4):
            last=rotate(self.path,d,keep=2)
        self.assertEqual(len(list(d.glob('wv-auto-*.sqlite3'))),2)
        self.assertTrue(other.is_file())
        self.assertEqual(check(last)['active'],1)
        copy=snapshot(last,self.dir/'恢复.sqlite3')
        self.assertTrue(Warehouse(copy).state()['paused'])
        with self.assertRaises(FileExistsError):
            snapshot(last,self.path)
        with self.assertRaises(ValueError):
            rotate(self.path,d,keep=0)

    def test_bad_snapshot(self):
        corrupt=self.dir/'损坏.db'
        corrupt.write_bytes(b'not a database')
        target=self.dir/'out.sqlite3'
        with self.assertRaises(sqlite3.Error):
            snapshot(corrupt,target)
        self.assertFalse(target.exists())
