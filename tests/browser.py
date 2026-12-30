"""独立临时库的 Chromium 交互验收。需要 playwright 与本机 Chromium。"""
import sys
import os
import shutil
from pathlib import Path
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from server import HTTPApp

def click(page,label):
    page.get_by_role('button',name=label,exact=True).first.click(timeout=15000)

def shot(page,name):
    if os.environ.get('WV_SHOTS'):
        page.screenshot(path=str(Path(os.environ['WV_SHOTS'])/(name+'.png')),timeout=30000)

def run():
    errors = []
    with tempfile.TemporaryDirectory() as tmp, HTTPApp(Path(tmp)/'browser.sqlite3',0) as app, sync_playwright() as pw:
        threading.Thread(target=app.serve_forever,daemon=True).start()
        url = f'http://127.0.0.1:{app.server_port}/'
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-proxy-server'])
        def openpage(address=url):
            page = browser.new_page(viewport={'width':1280,'height':760},reduced_motion='reduce')
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda msg:errors.append(msg.text[:200]) if msg.type=='error' and '401' not in msg.text and '404' not in msg.text else None)
            page.set_default_timeout(18000)
            page.goto(address)
            return page
        def login(name,first=False):
            p=openpage()
            p.click('button.enter')
            p.fill('#auth input[name=username]',name)
            p.fill('#auth input[name=password]','browser-test-only')
            if first:
                p.fill('#auth input[name=repeat]','browser-test-only')
                shot(p,'setup')
            p.click('#auth button[type=submit]')
            p.wait_for_selector("button.identity")
            p.wait_for_selector("#scene canvas")
            assert not p.locator('#error').is_visible()
            return p
        demo=openpage(url+'practice.html')
        demo.wait_for_selector('button:has-text("统计分析")')
        click(demo,'统计分析')
        demo.wait_for_selector('#graph-share canvas')
        shot(demo,'statistics')
        demo.set_viewport_size({'width':390,'height':844})
        click(demo,'全景监控')
        shot(demo,'narrow')
        demo.close()
        p=login('管理员甲',True)
        shot(p,'overview')
        click(p,'个人账号')
        click(p,'账号与日志')
        for role in ('访客','操作员'):
            click(p,'创建账号')
            p.locator('.shade input').nth(0).fill(role+'甲')
            p.locator('.shade input').nth(1).fill('browser-test-only')
            p.select_option('.shade select',role)
            click(p,'确认创建账号')
            p.wait_for_selector('.large')
        click(p,'关闭')
        print('管理员初始化、账号维护通过',flush=True)
        p.close()
        p=login('访客甲')
        click(p,'库存管理')
        assert p.get_by_role('button',name='新建任务').count()==0
        click(p,'数据中心')
        assert p.get_by_role('button',name='备份整个数据库').count()==0
        p.close()
        print('访客只读通过',flush=True)
        p=login('操作员甲')
        click(p,'答辩')
        click(p,'下一景')
        p.wait_for_selector('.tourBadge:has-text("月台交接")')
        click(p,'退出答辩')
        click(p,'启动入库演示')
        click(p,'暂停')
        p.wait_for_selector('button:has-text("继续")')
        click(p,'1× 速度')
        p.wait_for_selector('button:has-text("2× 速度")')
        click(p,'继续')
        p.wait_for_selector('em:has-text("已完成")',timeout=25000)
        click(p,'库存管理')
        p.fill('input[type=search]','A-03-02')
        assert '伺服电机' in p.locator('tbody').inner_text()
        print('操作员入库、暂停、倍速、结算通过',flush=True)
        p.close()
        app.shutdown()
        browser.close()
        assert not errors,errors
        print('Chromium PASS')

if __name__=='__main__':
    run()
