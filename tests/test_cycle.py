"""固定时钟，覆盖连续作业、冲突回滚、结算边界。"""
import sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from warehouse import Warehouse, DURATION

class Cycle(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.now=1800000000000
        self.w=Warehouse(Path(tmp.name)/'w.db',lambda:self.now)
    def start(self,kind,slot,**other):
        return self.w.command(dict(action='start',version=self.w.state()['version'],
                                   type=kind,slot=slot,**other))
    def count(self):
        return sum(s['qty'] for s in self.w.state()['slots'])
    def test_round_trip(self):
        for i in range(1,31):
            self.start('入库','A-03-02',name='伺服电机',qty=i)
            self.now+=DURATION
            self.assertEqual(self.count(),2082+i)
            self.start('移库','A-03-02',destination=self.empty())
            dest=self.w.state()['active']['destination']
            self.now+=DURATION
            self.assertEqual(self.count(),2082+i)
            self.start('出库',dest)
            self.now+=DURATION
            self.assertEqual(self.count(),2082)
        self.assertEqual(len(self.w.state()['history']),90)
    def empty(self):
        return next(x['id'] for x in self.w.state()['slots'] if not x['qty'])
    def test_rollback(self):
        self.start('移库','A-01-01',destination='A-03-02')
        with self.w.transaction() as db:
            db.execute("UPDATE slots SET name='伺服电机',qty=1 WHERE id='A-03-02'")
        self.now+=DURATION
        with self.assertRaises(RuntimeError):self.w.tick()
        with self.w.transaction() as db:
            self.assertEqual(db.execute("SELECT qty FROM slots WHERE id='A-01-01'").fetchone()[0],16)
            self.assertIsNotNone(self.w.active(db))
    def test_end(self):
        self.start('入库','A-03-02',name='伺服电机',qty=12)
        self.now+=DURATION-1
        self.assertEqual(self.count(),2082)
        self.now+=1
        for _ in range(10):self.assertEqual(self.count(),2094)
        self.assertEqual(len(self.w.state()['history']),1)
