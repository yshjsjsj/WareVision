"""增量同步和大历史的可重复测试。批量构造已完成任务，不往用户目录写数据。"""
import json
from pathlib import Path
import tempfile
import unittest
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from warehouse import Warehouse,DURATION


class Delta(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/'history.db'
        self.now=1800000000000
        self.app=Warehouse(self.path,lambda:self.now)
        self.start=dict(action='start',type='入库',slot='A-03-02',name='伺服电机',qty=12)

    def test_anchor_and_reconnect(self):
        s=self.app.state()
        self.app.command(dict(self.start,version=s['version']))
        self.now+=DURATION
        old=self.app.state()
        first=old['history'][0]['id']
        partial=self.app.command(dict(self.start,type='出库',version=old['version'],after=first))
        self.assertEqual(partial['history'],[])
        self.assertEqual(partial['after'],first)
        self.now+=DURATION
        diff=self.app.state(old['version'],first)
        full=self.app.state()
        self.assertEqual(diff['history']+old['history'],full['history'])
        self.assertEqual(self.app.state(old['version'],'unknown'),full)
        restart=Warehouse(self.path,lambda:self.now)
        self.assertNotIn('after',restart.state(old['version'],first))
        self.assertEqual(restart.state(old['version'],first)['history'],full['history'])

    def test_ten_thousand(self):
        with self.app.transaction() as db:
            db.executemany('''INSERT INTO tasks
                (number,id,type,slot,name,qty,started_ms,anchor_ms,finished_ms,elapsed_ms)
                VALUES(?,?,?,'A-03-02','伺服电机',12,?,?,?,14000)''',
                ((n,f'BENCH-{n}',('入库','出库')[n%2],n*20000,n*20000,n*20000+14000)
                 for n in range(18,10018)))
            db.execute('UPDATE warehouse SET next_number=10018,version=20000')
        full=self.app.state()
        self.assertEqual(len(full['history']),10000)
        brief=self.app.state(full['version'])
        delta=self.app.command(dict(self.start,version=full['version'],after='BENCH-10017'))
        self.assertEqual(len(delta['history']),0)
        def size(data):
            return len(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())
        self.assertLess(size(delta),size(full)*.03)
        self.assertLess(size(brief),250)
        print('合成一万笔流水，JSON 字节数（全量 / 启动任务增量 / 版本不变）',
              size(full),size(delta),size(brief))
