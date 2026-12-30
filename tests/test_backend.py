"""运行 python -B tests/test_backend.py。每项测试使用独立临时库。"""
import concurrent.futures
import json
import sqlite3
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, build_opener, ProxyHandler

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from warehouse import Warehouse, Rejected, DURATION
from server import HTTPApp


class StockTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / '自动化测试.sqlite3'
        self.now = 1_800_000_000_000
        self.wh = Warehouse(self.path, lambda: self.now)
        self.params = dict(action='start', type='入库', slot='A-03-02', qty=12, name='伺服电机')

    def start(self, **options):
        snapshot = self.wh.state()
        return self.wh.command({**self.params, 'version':snapshot['version'], **options})

    def control(self, action, **options):
        s = self.wh.state()
        return self.wh.command(dict(version=s['version'],action=action,id=s['active']['id'],**options))

    def test_seed_and_delta(self):
        stock = self.wh.state()
        self.assertEqual(len(stock['slots']),192)
        self.assertEqual(sum(s['qty'] for s in stock['slots']),2082)
        self.assertEqual(sum(s['qty'] == 0 for s in stock['slots']),48)
        self.assertNotIn('slots',self.wh.state(stock['version']))

    def test_roundtrip(self):
        source = self.wh.state()['slots']
        for s in source:
            if s['qty']:
                continue
            reserved = self.start(slot=s['id'])
            self.assertEqual(reserved['slots'],source)
            self.now += DURATION
            done = self.wh.state()
            self.assertEqual(done['history'][0]['qty'],12)
            outbound = self.start(type='出库',slot=s['id'],name='忽略此项',qty=9999)
            self.assertEqual(outbound['active']['qty'],12)
            self.assertEqual(outbound['active']['name'],'伺服电机')
            self.now += DURATION
            self.wh.tick()
            self.wh.tick()
            self.assertEqual(self.wh.state()['slots'],source)
        self.assertEqual(len(self.wh.state()['history']),96)

    def test_pause_speed_restart_and_finish(self):
        start = self.start()
        self.now += 5000
        hold = self.control('pause')
        self.assertEqual(hold['elapsed'],5000)
        self.control('speed',speed=2)
        self.now += 90000
        self.wh = Warehouse(self.path, lambda:self.now)
        self.assertTrue(self.wh.state()['paused'])
        self.assertEqual(self.wh.state()['elapsed'],5000)
        self.control('resume')
        self.now += 4499
        self.assertIsNotNone(self.wh.state()['active'])
        self.now += 1000
        self.wh = Warehouse(self.path, lambda:self.now)
        end = self.wh.state()
        self.assertIsNone(end['active'])
        self.assertEqual(end['history'][0]['time'],self.now-999)
        self.assertEqual(end['history'][0]['id'],start['active']['id'])
        self.assertEqual(len(end['history']),1)

    def test_rejected_requests_do_not_consume_numbers(self):
        for opt in [dict(qty=0),dict(qty=True),dict(qty=1.5),dict(qty=10000),dict(name='  '),
                    dict(name='物'*25),dict(name='x\x00y'),dict(type='出库'),dict(slot='X-99-99'),
                    dict(type='移库'),dict(slot='A-01-01')]:
            with self.assertRaises(Rejected):
                self.start(**opt)
        self.assertTrue(self.start()['active']['id'].endswith('-018'))
        with self.assertRaises(Rejected):
            self.control('speed',speed=0)
        with self.assertRaises(Rejected):
            self.start(slot='A-04-02')

    def test_backup(self):
        self.start()
        self.now += DURATION
        path = self.path.with_name('备份.sqlite3')
        self.wh.backup(path)
        c = sqlite3.connect(path)
        self.addCleanup(c.close)
        self.assertEqual(c.execute('PRAGMA integrity_check').fetchone()[0],'ok')
        self.assertEqual(c.execute('SELECT SUM(qty) FROM slots').fetchone()[0],2094)
        self.assertEqual(c.execute('SELECT COUNT(*) FROM tasks WHERE finished_ms IS NOT NULL').fetchone()[0],1)

    def test_rollback(self):
        self.start()
        with self.wh.transaction() as db:
            db.execute("""CREATE TRIGGER fail_finish BEFORE UPDATE OF finished_ms ON tasks
                          BEGIN SELECT RAISE(ABORT, '模拟故障'); END""")
        self.now += DURATION
        with self.assertRaises(sqlite3.IntegrityError):
            self.wh.tick()
        with self.wh.transaction() as db:
            self.assertEqual(db.execute('SELECT SUM(qty) FROM slots').fetchone()[0],2082)
            self.assertIsNotNone(self.wh.active(db))
            db.execute('DROP TRIGGER fail_finish')
        self.assertEqual(len(self.wh.state()['history']),1)

    def test_http_concurrency(self):
        with HTTPApp(self.path,0) as app:
            th = threading.Thread(target=app.serve_forever,daemon=True)
            th.start()
            try:
                base = f'http://127.0.0.1:{app.server_port}'
                headers = {'X-WareVision':'1','Content-Type':'application/json'}
                def call(url, data=None, custom=headers):
                    req = Request(base+url, json.dumps(data).encode() if data else None,headers=custom)
                    try:
                        with build_opener(ProxyHandler({})).open(req,timeout=4) as r:
                            return r.status,r.read()
                    except HTTPError as e:
                        with e:
                            return e.code,e.read()
                self.assertEqual(call('/api/state')[0],401)
                req = Request(base+'/api/setup', json.dumps(dict(username='测试',password='test-only-123')).encode(), headers=headers)
                with build_opener(ProxyHandler({})).open(req) as r:
                    headers['Cookie'] = r.headers['Set-Cookie'].split(';')[0]
                s = json.loads(call('/api/state')[1])
                cmd = dict(self.params,version=s['version'])
                with concurrent.futures.ThreadPoolExecutor(4) as pool:
                    codes = list(pool.map(lambda _: call('/api/command',cmd)[0],range(4)))
                self.assertEqual(sorted(codes),[201,409,409,409])
                self.assertEqual(call('/api/state',custom={})[0],403)
                self.assertEqual(call('/api/command',cmd,{**headers,'Origin':'https://invalid.test'})[0],403)
                self.assertEqual(call('/backend/server.py')[0],404)
                self.assertEqual(call('/data/warehouse.sqlite3')[0],404)
                self.assertTrue(call('/api/backup')[1].startswith(b'SQLite format 3'))
                self.assertIn(b'warevision-mode',call('/')[1])
            finally:
                app.shutdown()
                th.join()


if __name__=='__main__':
    unittest.main(verbosity=2)
