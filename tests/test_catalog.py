from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from warehouse import Warehouse,Rejected,initial_slots,DURATION


class CatalogTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)/'db.sqlite3'
        self.now = 1800000000000
        self.db = Warehouse(self.path,lambda:self.now)
        self.move = dict(action='start',type='移库',slot='A-01-01',destination='A-03-02',name='忽略',qty=9999)
        self.item = dict(action='product',name='转子',code='rot-7',category='五金',low=5,high=15)

    def send(self,**data):
        return self.db.command(dict(version=self.db.state()['version'],**data),actor='调度甲')

    def test_move_restart(self):
        start = self.db.state()['slots']
        active = self.send(**self.move)
        self.assertEqual(active['active']['qty'],start[0]['qty'])
        self.assertEqual(active['slots'],start)
        self.now += 7000
        self.db = Warehouse(self.path,lambda:self.now)
        self.assertEqual(self.db.state()['slots'],start)
        self.now += 7000
        self.db.tick()
        self.db.tick()
        end = self.db.state()
        self.assertEqual(sum(r['qty'] for r in end['slots']),2082)
        self.assertEqual(end['slots'][0]['qty'],0)
        self.assertEqual(end['slots'][9]['qty'],start[0]['qty'])
        self.assertEqual(end['slots'][9]['name'],start[0]['name'])
        self.assertEqual(len(end['history']),1)
        self.assertEqual(end['history'][0]['actor'],'调度甲')
        self.assertEqual(end['history'][0]['destination'],'A-03-02')

    def test_atomic(self):
        self.send(**self.move)
        with self.db.transaction() as db:
            db.execute("UPDATE slots SET qty=1,name='故障测试' WHERE id='A-03-02'")
        self.now += DURATION
        with self.assertRaises(RuntimeError):
            self.db.tick()
        with self.db.transaction() as db:
            self.assertTrue(db.execute("SELECT qty FROM slots WHERE id='A-01-01'").fetchone()[0])
            self.assertIsNotNone(self.db.active(db))

    def test_invalid(self):
        for d in ('A-01-01','B-99-02','A-01-02',[],None):
            with self.assertRaises(Rejected):
                self.send(**dict(self.move,destination=d))
        with self.assertRaises(Rejected):
            self.send(**dict(self.move,slot='A-03-02'))

    def test_product(self):
        for x in [dict(low=17),dict(high=True),dict(category=''),dict(code='++')]:
            with self.assertRaises(Rejected):
                self.send(**dict(self.item,**x))
        with self.assertRaises(Rejected):
            self.send(action='start',type='入库',name='转子',qty=10,slot='A-03-02')
        self.send(**self.item)
        with self.assertRaises(Rejected):
            self.send(**self.item)
        out=self.send(**dict(self.item,editing=True,low=4))
        self.assertEqual(next(p['low'] for p in out['products'] if p['code']=='ROT-7'),4)
        self.send(action='start',type='入库',name='转子',qty=10,slot='A-03-02')
        self.now+=DURATION
        self.assertEqual(self.db.state()['slots'][9]['name'],'转子')

    def test_upgrade_v04(self):
        path=self.path.with_name('v04.sqlite3')
        old=sqlite3.connect(path)
        old.executescript(Path(__file__).with_name('v04.sql').read_text(encoding='utf8'))
        old.execute('INSERT INTO warehouse VALUES(1,12,24)')
        old.executemany('INSERT INTO slots VALUES(?,?,?,?,?,?)',initial_slots())
        for n in range(18,24):
            typ='入库' if n%2==0 else '出库'
            old.execute('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        (n,f'T-{n}',typ,'A-03-02','旧商品',22,'FL-02',10,10,14000,1,0,14010))
        old.commit()
        old.close()
        for _ in range(2):
            upgraded=Warehouse(path)
            state=upgraded.state()
            self.assertEqual(len(state['history']),6)
            self.assertEqual(state['serial'],24)
            self.assertEqual(sum(r['qty'] for r in state['slots']),2082)
            self.assertIn('旧商品',[p['name'] for p in state['products']])
        t=upgraded.command(dict(self.move,version=state['version']))['active']
        self.assertTrue(t['id'].endswith('024'))
