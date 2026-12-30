"""仓境 1.1.0。只监听本机。运行 python backend/server.py --open 启动。"""
import argparse
import json
from http.cookies import SimpleCookie
import os
import sqlite3
import ssl
import re
import secrets
import time
import sys
import tempfile
import threading
import traceback
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, unquote

# Windows 嵌入式解释器使用隔离搜索路径，显式加入本项目的后端目录。
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from warehouse import Warehouse, Rejected, CST
from access import Access, log, REMEMBER_SECONDS

ROOT = HERE.parent
ASSETS = {
    'index.html', 'src/styles.css', 'src/icons.js', 'src/app.js','src/tour.js','src/catalog.js','src/reports.js', 'src/stock.js',
    'src/scene.js', 'src/surfaces.js', 'src/equipment.js', 'src/sync.js',
    'vendor/three.js', 'vendor/vue.js', 'vendor/echarts.js'
}
TYPES = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript'}


class HTTPApp(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'

    def __init__(self, db_path, port, *, public_origin=None, cert=None, key=None):
        if bool(cert)!=bool(key) or (public_origin and cert):
            raise ValueError('本机 HTTPS 需要证书与私钥，不能同时设置反向代理域名')
        if public_origin:
            if not re.fullmatch(r'https://[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?', public_origin):
                raise ValueError('代理地址仅可填写 https://域名 和可选端口')
            if urlsplit(public_origin).port==0:
                raise ValueError('无效端口')
            if not Path(db_path).is_file():
                raise RuntimeError('请先在本机创建管理员，再启用代理')
        self.origin = public_origin
        self.secure = bool(cert or public_origin)
        self.pairing = None
        super().__init__(('127.0.0.1', port), Handler)
        try:
            if cert:
                ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                ctx.minimum_version = ssl.TLSVersion.TLSv1_2
                ctx.load_cert_chain(cert,key)
                self.socket = ctx.wrap_socket(self.socket, server_side=True, do_handshake_on_connect=False)
            self.store = Warehouse(db_path)
            self.access = Access(self.store)
            if public_origin and self.access.status()['setup']:
                raise RuntimeError('请先在本机创建管理员，再启用代理')
            self.signal = threading.Event()
            self.stopping = False
            self.worker = threading.Thread(target=self.run_timer, daemon=True)
            self.worker.start()
        except Exception:
            super().server_close()
            raise

    def desktop_fragment(self, device):
        # 只在本机启动窗口主动打开的浏览器中配对，链接一次有效。
        if self.secure or not self.access.cards(device):
            return ''
        nonce = secrets.token_urlsafe(32)
        self.pairing = (nonce, time.monotonic()+120, device)
        return '#pair='+nonce

    def run_timer(self):
        # 没有任务或已暂停时休眠，创建任务或改速时重新计算唤醒时间。
        while not self.stopping:
            self.signal.clear()
            try:
                delay = self.store.tick()
            except Exception:
                traceback.print_exc()
                delay = 3
            if self.stopping:
                return
            self.signal.wait(delay)

    def server_close(self):
        self.stopping = True
        self.signal.set()
        self.worker.join(timeout=3)
        super().server_close()


class Handler(BaseHTTPRequestHandler):
    server_version = 'WareVision/1.0'
    sys_version = ''
    timeout = 8

    def log_message(self, *args):
        pass

    def respond(self, data, mime, code=200, attachment=None):
        self.send_response(code)
        if hasattr(self,'cookie'):
            self.send_header('Set-Cookie',self.cookie)
        if hasattr(self,'device_cookie'):
            self.send_header('Set-Cookie',self.device_cookie)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        if attachment:
            self.send_header('Content-Disposition', 'attachment; filename="'+attachment+'"')
        self.end_headers()
        self.wfile.write(data)

    def json(self, data, code=200):
        self.respond(json.dumps(data, ensure_ascii=False, separators=(',',':')).encode('utf-8'),
                     'application/json; charset=utf-8', code)

    def route(self):
        port = self.server.server_port
        host = self.headers.get('Host','').lower()
        if self.server.origin:
            if host != urlsplit(self.server.origin).netloc:
                raise Rejected('访问域名与配置不符',403)
        elif host not in (f'127.0.0.1:{port}', f'localhost:{port}'):
            raise Rejected('请通过本机地址打开',403)
        origin = self.server.origin or ('https://' if self.server.secure else 'http://')+host
        url = urlsplit(self.path)
        if self.command == 'GET' and not url.path.startswith('/api/'):
            key = 'index.html' if url.path in ('/','/practice.html') else url.path.removeprefix('/')
            if key not in ASSETS:
                raise Rejected('没有此资源',404)
            file = ROOT / key
            body = file.read_bytes()
            if key == 'index.html':
                mode = 'practice' if url.path=='/practice.html' else 'database'
                tag = f'<head>\n<meta name="warevision-mode" content="{mode}">'
                body = body.replace(b'<head>',tag.encode('ascii'),1)
            return self.respond(body, TYPES[file.suffix]+'; charset=utf-8')
        if self.headers.get('X-WareVision') != '1' or self.headers.get('Origin', origin) != origin:
            raise Rejected('请在仓境页面中操作',403)
        data = None
        if self.command == 'POST':
            size = self.headers.get('Content-Length','')
            if not size.isascii() or not size.isdigit() or len(size)>5 or not 0 < int(size) <= 8192:
                raise Rejected('请求体长度无效',413)
            if self.headers.get_content_type() != 'application/json':
                raise Rejected('请使用 JSON 请求',415)
            try:
                data = json.loads(self.rfile.read(int(size)).decode('utf-8'))
            except (ValueError, RecursionError):
                raise Rejected('无法解析请求内容')
            if not isinstance(data,dict):
                raise Rejected('请求格式无效')
        cookies = SimpleCookie()
        cookies.load(self.headers.get('Cookie',''))
        self.cookie_key = 'wv_'+str(port)
        self.device_name = 'wv_quick_'+str(port)
        self.device = cookies[self.device_name].value if self.device_name in cookies else None
        token = cookies[self.cookie_key].value if self.cookie_key in cookies else None
        # 账号验证和业务操作共用互斥锁，防止停用与写入相互穿插。网络写入在锁外。
        with self.server.store.lock:
            result, code = self.api(url, data, token)
        if isinstance(result,bytes):
            filename = datetime.now(CST).strftime('WareVision-%Y%m%d-%H%M%S.sqlite3')
            return self.respond(result,'application/octet-stream',attachment=filename)
        self.json(result,code)

    def set_device(self, device):
        self.device = device
        self.device_cookie = (f'{self.device_name}={device}; Max-Age={REMEMBER_SECONDS}; '
                              'Path=/api/; HttpOnly; SameSite=Strict')

    def api(self,url,data,token):
        access,store = self.server.access,self.server.store
        path = url.path
        cookie = '; Path=/; HttpOnly; SameSite=Strict'
        if self.server.secure:
            cookie += '; Secure'
        if path=='/api/setup' and self.server.origin:
            raise Rejected('代理模式不提供初始化',403)
        if data is None and path == '/api/status':
            return access.status(),200
        if not self.server.secure:
            if path == '/api/pair' and data is not None:
                pair = self.server.pairing
                code = data.get('code')
                if (not pair or time.monotonic()>=pair[1] or not isinstance(code,str)
                    or not code.isascii() or not secrets.compare_digest(pair[0],code)):
                    raise Rejected('本次快捷登录链接已过期，请用密码登录',403)
                self.server.pairing = None
                self.set_device(pair[2])
                return {},200
            if path == '/api/cards':
                if data is not None:
                    access.forget(self.device,data.get('username'))
                return dict(cards=access.cards(self.device)),200
            if path == '/api/quick' and data is not None:
                key = access.quick_login(self.device,data.get('username'),token)
                self.cookie = self.cookie_key+'='+key+cookie
                return access.authorize(key),200
        if data is not None and path in ('/api/setup','/api/login'):
            key = access.login(data,path=='/api/setup',token)
            if not self.server.secure and data.get('remember') is True:
                device = self.device if access.cards(self.device) else secrets.token_urlsafe(32)
                access.remember(device,data['username'])
                self.set_device(device)
            self.cookie = self.cookie_key+'='+key+cookie
            return access.authorize(key),200
        if data is not None and path=='/api/logout':
            access.sessions.pop(token,None)
            self.cookie = self.cookie_key+'=; Max-Age=0'+cookie
            return {},200
        user = access.authorize(token,write=path=='/api/command',
                                admin=path in ('/api/backup','/api/accounts') or (path=='/api/command' and bool(data) and data.get('action')=='product'),
                                expected=unquote(self.headers['X-Account']) if 'X-Account' in self.headers else None)
        name = user['username']
        if path == '/api/accounts':
            return (access.panel() if data is None else access.edit(name,data)),200
        if data is None and path == '/api/state':
            version = parse_qs(url.query).get('since', [None])[0]
            after = parse_qs(url.query).get('after', [None])[0]
            return dict(store.state(version,after),user=user),200
        if data is None and path == '/api/backup':
            with tempfile.TemporaryDirectory() as tmp:
                file = Path(tmp)/'snapshot.sqlite3'
                store.backup(file)
                with store.transaction() as db:
                    log(db,name,'下载数据库备份')
                return file.read_bytes(),200
        if data is not None and path == '/api/password':
            access.change_password(name,data)
            self.cookie = self.cookie_key+'=; Max-Age=0'+cookie
            return {},200
        if data is not None and path == '/api/command':
            result = store.command(data,actor=name)
            self.server.signal.set()
            return result,201 if data.get('action')=='start' else 200
        raise Rejected('没有此接口',404)

    def do_GET(self):
        try:
            self.route()
        except Rejected as e:
            self.json({'message': str(e)},e.status)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except Exception:
            traceback.print_exc()
            self.json({'message':'服务端暂时不可用，请检查启动窗口和数据库'},500)

    do_POST = do_GET


def main():
    parser = argparse.ArgumentParser(description='WareVision 1.1.0')
    parser.add_argument('--port', default=8765, type=int)
    parser.add_argument('--db', type=Path, default=ROOT/'data'/'warehouse.sqlite3')
    parser.add_argument('--open', action='store_true', help='自动打开默认浏览器')
    parser.add_argument('--public-origin',help='同机 HTTPS 反向代理的外部源，例如 https://warehouse.example.org')
    parser.add_argument('--cert',type=Path,help='本机 HTTPS 证书')
    parser.add_argument('--key',type=Path,help='本机 HTTPS 私钥')
    options = parser.parse_args()
    if not 0 <= options.port <= 65535:
        parser.error('端口号超出范围')
    try:
        server = HTTPApp(options.db,options.port,public_origin=options.public_origin,cert=options.cert,key=options.key)
    except (OSError, sqlite3.Error, RuntimeError, ValueError) as e:
        print('启动失败。请检查端口是否已被占用，项目目录是否可写。')
        print(e)
        return 1
    with server:
        scheme = 'https' if server.secure else 'http'
        address = (server.origin or f'{scheme}://127.0.0.1:{server.server_port}')+'/'
        print('仓境 · 三维仓储中心 v1.1.0')
        print('访问地址',address)
        print('数据库',options.db.resolve())
        print('保持此窗口运行。按 Ctrl+C 关闭服务。',flush=True)
        if options.open:
            device_file = options.db.parent/'desktop.dat'
            if os.name=='nt' and not server.secure and device_file.is_file():
                try:
                    from desktop import read_key
                    address += server.desktop_fragment(read_key(device_file))
                except (OSError,ValueError):
                    print('无法读取本机快捷登录记录，可使用账号密码登录。')
            try:
                if os.name=='nt':
                    os.startfile(address)
                else:
                    webbrowser.open(address)
            except OSError:
                print('请在浏览器中打开上面的网址。')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == '__main__':
    sys.exit(main())
