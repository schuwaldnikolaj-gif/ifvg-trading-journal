import unittest
from sync import closed

class Matching(unittest.TestCase):
    def test_partial(self):
        a=['A','ES','1','10','2','10','50','2']
        b=['A','ES','2','11','-1','11','50','1']
        c=['A','ES','3','12','-1','9','50','1']
        rows=list(closed([c,a,a,b,b], 'NT8'))
        self.assertEqual([x['trade'][8] for x in rows],['48','-52'])
        self.assertFalse(list(closed([a,['B']+b[1:]],'NT8')))

    def test_mt(self):
        a=['A','FX','1','10','0.1','10','1','1',123,'0']
        b=['A','FX','2','11','-0.1','11','1','1',123,'15']
        self.assertEqual(float(next(closed([a,b],'MT5'))['trade'][8]),13)

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch, Mock
import os
from sync import Client, connected, cycle


class Recovery(unittest.TestCase):
    @patch.dict(os.environ, {'IFVG_ACCOUNTS':'','IFVG_MT5':''})
    def test_disconnect_and_retry(self):
        with TemporaryDirectory() as tmp:
            folder=Path(tmp)
            status=folder/'connected.txt'
            status.write_text('FNFT1\nOther\n')
            self.assertEqual(connected(folder),[])
            status.write_text('FNFT1\nFNFT2\n')
            self.assertEqual(connected(folder),['FNFT1','FNFT2'])
            (folder/'fills.csv').write_text('FNFT1,ES,a,10,1,1,50,1\nFNFT1,ES,b,11,-1,2,50,1\n')
            client=Mock()
            sent=set()
            client.post.side_effect=TimeoutError()
            with self.assertRaises(TimeoutError):
                cycle(client,folder,sent)
            self.assertFalse(sent)
            client.post.side_effect=None
            self.assertEqual(cycle(client,folder,sent),(2,1))
            self.assertEqual(cycle(client,folder,sent),(2,0))
            os.utime(status,(1,1))
            self.assertEqual(connected(folder),[])

    @patch('sync.urlopen')
    def test_refresh(self,request):
        c=Client('https://test.supabase.co','public')
        c.refresh='old'
        request.return_value.__enter__.return_value.read.return_value=b'{"access_token":"new","refresh_token":"rotated","expires_in":3600}'
        c.post('/rest/v1/ifvg_inbox',[])
        self.assertEqual(c.refresh,'rotated')
        self.assertEqual(request.call_args.args[0].get_header('Authorization'),'Bearer new')
        with self.assertRaises(ValueError):
            Client('http://test.supabase.co','x')
