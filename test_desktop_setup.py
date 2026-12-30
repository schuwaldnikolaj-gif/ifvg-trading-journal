import tempfile
import unittest
from pathlib import Path
from desktop_setup import prepare, REQUIRED, complete


class Installer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.source = self.base/'Downloads (2)'
        for name in (*REQUIRED,'Screenshot-Ordner.cmd','manifest.json','ui.js','assets/app-icon.png','test.css'):
            p = self.source/name
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_text('fixture')

    def test_incomplete_destination(self):
        root = self.base/'LiveUpClub'
        root.mkdir()
        (root/'index.html').write_text('keep')
        data = self.base/'IFVG'/'journal.json.gz'
        data.parent.mkdir()
        data.write_bytes(b'keep')
        app = prepare(self.base,self.source)
        self.assertTrue(complete(app))
        self.assertTrue((app/'assets/app-icon.png').exists())
        self.assertEqual(prepare(self.base,self.source),app)
        self.assertEqual(data.read_bytes(),b'keep')
        self.assertEqual((root/'index.html').read_text(),'keep')

    def test_missing_destination(self):
        self.assertTrue(complete(prepare(self.base,self.source)))

    def test_incomplete_package(self):
        (self.source/'bridge/local.js').unlink()
        with self.assertRaisesRegex(RuntimeError,'local.js'):
            prepare(self.base,self.source)

    def test_existing(self):
        root = self.base/'LiveUpClub'
        self.source.rename(root)
        self.assertEqual(prepare(self.base,self.source),root)

    def test_upgrade_older_install(self):
        old = self.base/'LiveUpClub'
        (old/'bridge').mkdir(parents=True)
        for name in ('index.html','Journal-Lokal.cmd','bridge/sync.py','bridge/local_server.py','bridge/local.js'):
            (old/name).write_text('old')
        new=prepare(self.base,self.source)
        self.assertNotEqual(old,new)
        self.assertEqual((old/'index.html').read_text(),'old')
        self.assertTrue((new/'bridge/ocr.py').exists())
