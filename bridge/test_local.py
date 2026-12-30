import gzip
import json
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen, Request
from urllib.error import HTTPError

from local_server import serve


class LocalTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        server = serve(self.folder,0)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.url = 'http://127.0.0.1:'+str(server.server_port)

    def call(self, body=None, **headers):
        req = Request(self.url+'/journal',body,{'X-IFVG':'local',**headers})
        with urlopen(req) as r:
            return r.headers['X-Journal-Revision'], r.read()

    def test_revision_and_recovery(self):
        rev,raw = self.call()
        self.assertEqual(raw,b'null')
        def payload(i):
            doc = {'accounts':[], 'trades':[], 'version':i}
            return json.dumps({'cacheFormat':1,'payload':json.dumps({'document':doc})}).encode()
        rev2,_ = self.call(payload(1),**{'If-Match':rev})
        with self.assertRaises(HTTPError) as err:
            self.call(payload(2),**{'If-Match':rev})
        self.assertEqual(err.exception.code,409)
        self.assertEqual(self.call()[1],payload(1))
        self.call(payload(3),**{'If-Match':rev2})
        self.assertEqual(gzip.decompress((self.folder/'previous.json.gz').read_bytes()),payload(1))

    def test_origin_and_host(self):
        for headers in [{'Origin':'https://example.com'},{'Host':'example.com'},{'X-IFVG':''}]:
            with self.assertRaises(HTTPError) as err:
                self.call(**headers)
            self.assertEqual(err.exception.code,403)

    def test_screenshot_folder(self):
        def read(path):
            with urlopen(Request(self.url+path,headers={'X-IFVG':'local'})) as result:
                return result.read()
        self.assertEqual(json.loads(read('/shots')),[])
        folder=self.folder/'Screenshots'
        (folder/'private.txt').write_bytes(b'ignored')
        (folder/'chart.PNG').write_bytes(b'example')
        items=json.loads(read('/shots'))
        self.assertEqual([x['name'] for x in items],['chart.PNG'])
        self.assertEqual(read('/shots/'+items[0]['id']),b'example')
        with self.assertRaises(HTTPError):
            read('/shots/private.txt')
        with self.assertRaises(HTTPError):
            urlopen(self.url+'/shots')
