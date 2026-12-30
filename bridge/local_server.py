"""Loopback-only journal. Requires only Python 3 and the extracted app."""
import gzip
import hashlib
import json
import os
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from ocr import recognize
import mt_local
import chart_tools
from sync import connected, poll

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 128 * 1024 * 1024


def screenshots(folder):
    directory = folder/'Screenshots'
    if directory.resolve()!=folder.resolve()/'Screenshots':
        raise ValueError('Unexpected screenshot directory')
    directory.mkdir(exist_ok=True)
    for path in directory.iterdir():
        if path.suffix.lower() not in {'.png','.jpg','.jpeg','.webp'}:
            continue
        try:
            if path.is_symlink() or not path.is_file():
                continue
            stat = path.stat()
        except FileNotFoundError:
            continue
        if not 0 < stat.st_size <= 12000000:
            continue
        ident = hashlib.sha256(f'{path.name}:{stat.st_mtime_ns}:{stat.st_size}'.encode()).hexdigest()
        yield path, dict(id=ident, name=path.name, time=int(stat.st_mtime*1000))


class Journal:
    def __init__(self, folder):
        self.folder = folder
        folder.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.file = folder/'journal.json.gz'
        self.revision = secrets.token_hex(16)

    def read(self):
        if not self.file.exists():
            return b'null'
        with gzip.open(self.file,'rb') as f:
            raw = f.read(LIMIT+1)
        if len(raw)>LIMIT or not isinstance(json.loads(raw),dict):
            raise ValueError('Invalid journal')
        return raw

    def write(self, raw):
        record = json.loads(raw)
        if not isinstance(record,dict) or not record.get('cacheFormat'):
            raise ValueError('Invalid cache')
        document = json.loads(record['payload'])['document']
        if not all(isinstance(document[k],list) for k in ('accounts','trades')):
            raise ValueError('Invalid document')
        tmp = self.folder/'journal.tmp'
        with tmp.open('wb') as f:
            f.write(gzip.compress(raw,compresslevel=2))
            f.flush()
            os.fsync(f.fileno())
        if self.file.exists():
            backup = self.folder/'backup.tmp'
            backup.write_bytes(self.file.read_bytes())
            backup.replace(self.folder/'previous.json.gz')
        tmp.replace(self.file)
        self.revision = secrets.token_hex(16)


ocr_lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def send(self, body, mime='application/json', code=200):
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',
            "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; "
            "worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('X-Journal-Revision',self.server.journal.revision)
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        host = '127.0.0.1:'+str(self.server.server_port)
        return self.headers.get('Host')==host and self.headers.get('Origin','http://'+host)=='http://'+host

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        path = urlsplit(self.path).path
        if path in ('/','/index.html'):
            page = (ROOT/'index.html').read_text(encoding='utf-8')
            tag = '<script src="./vendor/supabase.js"></script>'
            if page.count(tag)!=1:
                return self.send_error(500)
            page = page.replace(tag,'<script src="/local.js"></script><script src="/chart-tools.js"></script>')
            page = page.replace('if ("serviceWorker" in navigator)', 'if (false)')
            return self.send(page.encode(),'text/html; charset=utf-8')
        if path=='/local.js':
            return self.send((ROOT/'bridge/local.js').read_bytes(),'application/javascript')
        if path in ('/journal','/feed','/shots') or path.startswith('/shots/'):
            if self.headers.get('X-IFVG')!='local':
                return self.send_error(403)
            store = self.server.journal
            try:
                if path=='/shots':
                    return self.send(json.dumps([item for _,item in screenshots(store.folder)]).encode())
                if path.startswith('/shots/'):
                    for file,item in screenshots(store.folder):
                        if path=='/shots/'+item['id']:
                            with file.open('rb') as stream:
                                raw = stream.read(12000001)
                            if len(raw)<=12000000:
                                return self.send(raw,'application/octet-stream')
                    return self.send_error(404)
                if path=='/journal':
                    with store.lock:
                        return self.send(store.read())
                names = connected(store.folder)
                rows = [r['trade'] for r in poll(store.folder,names,include_mt=False)]
                return self.send(json.dumps(dict(names=names,rows=rows)).encode())
            except Exception:
                return self.send_error(500)
        file = (ROOT/path.lstrip('/')).resolve()
        types = {'.js':'application/javascript','.css':'text/css','.json':'application/json',
                 '.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'}
        if (file.parent not in (ROOT,ROOT/'assets') or file.suffix not in types
                or not file.is_file() or file.name=='sw.js'):
            return self.send_error(404)
        self.send(file.read_bytes(),types[file.suffix])

    def do_POST(self):
        if not self.allowed() or self.path not in ('/journal','/ocr','/mt5','/vision','/events','/frame') or self.headers.get('X-IFVG')!='local':
            return self.send_error(403)
        store = self.server.journal
        if self.path in ('/vision','/events','/frame'):
            try:
                size=int(self.headers.get('Content-Length',0))
                if not 0<size<=1600000:
                    return self.send_error(413)
                raw=self.rfile.read(size)
                if self.path=='/events':
                    result=chart_tools.recent(store.folder,json.loads(raw))
                elif not raw.startswith(b'\xff\xd8\xff'):
                    return self.send_error(400)
                elif self.path=='/frame':
                    result=dict(saved=chart_tools.save_frame(store.folder,raw,self.headers.get('X-Frame','')))
                else:
                    result=dict(text=chart_tools.analyze(raw))
                return self.send(json.dumps(result).encode())
            except RuntimeError as err:
                return self.send(json.dumps(dict(error=str(err))).encode(),code=503)
            except Exception:
                return self.send_error(503)
        if self.path=='/mt5':
            try:
                size = int(self.headers.get('Content-Length',0))
                if not 0<size<=1024:
                    return self.send_error(413)
                request = json.loads(self.rfile.read(size))
                expected = request['account']
                if not isinstance(expected,str):
                    return self.send_error(400)
                return self.send(json.dumps(mt_local.read(expected,request.get('minutes',0))).encode())
            except ValueError as exc:
                return self.send(json.dumps(dict(error=str(exc))).encode(),code=409)
            except Exception:
                return self.send(json.dumps(dict(error='MT5-Terminal und Anmeldung prüfen.')).encode(),code=503)
        if self.path=='/ocr':
            try:
                size = int(self.headers.get('Content-Length',0))
                if not 0<size<=1600000:
                    return self.send_error(413)
                image = self.rfile.read(size)
                with ocr_lock:
                    result = recognize(image)
                return self.send(json.dumps(dict(text=result)).encode())
            except Exception:
                return self.send_error(503)
        with store.lock:
            self.commit(store)

    def commit(self, store):
        if self.headers.get('If-Match')!=store.revision:
            return self.send_error(409)
        try:
            length = int(self.headers.get('Content-Length','0'))
            if not 0<length<=LIMIT:
                return self.send_error(413)
            store.write(self.rfile.read(length))
        except Exception:
            return self.send_error(500)
        self.send(b'{}')


def serve(folder,port=8765):
    server = ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.journal = Journal(folder)
    return server


if __name__=='__main__':
    with serve(Path(os.environ['LOCALAPPDATA'])/'IFVG') as server:
        url = 'http://127.0.0.1:8765/'
        print('IFVG lokal',url,'- Fenster offen lassen. Beenden mit Strg+C.')
        threading.Timer(.5,webbrowser.open,args=[url]).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
