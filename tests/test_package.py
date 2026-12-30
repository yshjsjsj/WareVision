"""源码完整性自检。可在随包解释器中运行，无需联网或第三方库。"""
import ast
from html.parser import HTMLParser
import importlib.util
from pathlib import Path
import re
import sys
import unittest
import zipfile
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from server import ASSETS


class Tags(HTMLParser):
    def __init__(self):
        super().__init__()
        self.modes=[]
        self.ids=[]
        self.resources=[]
    def handle_starttag(self,tag,attrs):
        val=dict(attrs)
        if tag=='meta' and val.get('name')=='warevision-mode':
            self.modes.append(val.get('content'))
        if 'id' in val:
            self.ids.append(val['id'])
        if tag in ('link','script','img'):
            src=val.get('src') or val.get('href')
            if src:
                self.resources.append(src)


class Package(unittest.TestCase):
    def test_assets(self):
        parser=Tags()
        parser.feed((ROOT/'index.html').read_text(encoding='utf8'))
        self.assertEqual(len(parser.ids),len(set(parser.ids)))
        self.assertEqual(set(parser.resources)|{'index.html'},ASSETS)
        for name in ASSETS:
            self.assertTrue((ROOT/name).is_file(),name)
            self.assertNotIn('..',name)
        self.assertFalse(any(i.startswith(('data/','backend/','tests/')) for i in ASSETS))

    def test_stdlib(self):
        for path in (ROOT/'backend').glob('*.py'):
            for node in ast.walk(ast.parse(path.read_text(encoding='utf8'))):
                if isinstance(node,ast.Import):
                    names=[a.name for a in node.names]
                elif isinstance(node,ast.ImportFrom):
                    names=[node.module]
                else:
                    continue
                for name in names:
                    self.assertIsNotNone(importlib.util.find_spec(name),name)

    def test_packed_assets_if_present(self):
        runtime=ROOT.parent/'runtime'
        if not runtime.exists():
            self.skipTest('源码仓库不包含 Windows 运行时')
        self.assertEqual((runtime/'python.exe').read_bytes()[:2],b'MZ')
        for file in ['_hashlib.pyd','_sqlite3.pyd','sqlite3.dll','_ssl.pyd','_socket.pyd','python313.dll','LICENSE.txt']:
            self.assertTrue((runtime/file).is_file())
        with zipfile.ZipFile(runtime/'python313.zip') as z:
            self.assertIsNone(z.testzip())
            for file in ['ssl.pyc','hashlib.pyc','secrets.pyc','http/cookies.pyc','http/server.pyc','sqlite3/__init__.pyc']:
                self.assertIn(file,z.namelist())
        for path in ['三维仓储中心-v1.1.0.html','WareVision-1.1.0-Practice.html']:
            body=(ROOT.parent/path).read_text(encoding='utf8')
            tags=Tags()
            tags.feed(body)
            self.assertEqual(tags.resources,[])
            self.assertIn('id="licenses"',body)
            self.assertEqual(tags.modes,['practice'] if 'Practice' in path else [])
            self.assertTrue(body.endswith('</html>'))

if __name__=='__main__':
    unittest.main(verbosity=2)
