import json
import tempfile
import unittest
from unittest.mock import patch,Mock
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
import chart_tools as c


class Charts(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)
        (self.folder/'connected.txt').write_text('FNFT1\nFNFT2\n')
        self.file=self.folder/'fills.csv'

    def test_partial_reversal_and_duplicates(self):
        stamp=datetime.now().isoformat()
        self.file.write_text(''.join(f'FNFT1,MNQ,{i},{stamp},{n},1,2,0\n' for i,n in [(1,2),(1,2),(2,-1),(3,-2),(4,1)]))
        result=c.recent(self.folder,{'nt':['FNFT1']})
        self.assertEqual([x['kind'] for x in result['events']],['Entry','Exit','Entry','Exit'])
        self.assertEqual(c.nt_events(self.folder,['FNFT2']),[])

    def test_no_backfill(self):
        self.file.write_text('FNFT1,ES,a,2020-01-01 10:00:00,1,1,50,1\n')
        self.assertFalse(c.recent(self.folder,{'nt':['FNFT1']})['events'])

    def test_save_once(self):
        name='Entry-'+'0'*24
        self.assertTrue(c.save_frame(self.folder,b'abc',name))
        self.assertFalse(c.save_frame(self.folder,b'def',name))
        with self.assertRaises(ValueError):
            c.save_frame(self.folder,b'x','../journal')

    @patch('chart_tools.mt_local.module')
    def test_mt_events(self,module):
        mt=module.return_value
        mt.account_info.return_value=SimpleNamespace(server='Demo',login=42)
        mt.DEAL_TYPE_BUY,mt.DEAL_TYPE_SELL=0,1
        mt.DEAL_ENTRY_IN,mt.DEAL_ENTRY_OUT,mt.DEAL_ENTRY_INOUT,mt.DEAL_ENTRY_OUT_BY=0,1,2,3
        mt.history_deals_get.return_value=[SimpleNamespace(type=0,entry=0,ticket=123,time_msc=1000)]
        self.assertEqual(c.mt_events('MT5:Demo:42')[0]['kind'],'Entry')
        with self.assertRaises(ValueError):
            c.mt_events('MT5:Demo:43')

    @patch('chart_tools.http.client.HTTPConnection')
    def test_vision(self,client):
        r=client.return_value.getresponse.return_value
        r.status=200
        r.read.return_value=json.dumps({'message':{'content':json.dumps(dict.fromkeys(c.FIELDS,'test'))}})
        self.assertIn('Replayfrage: test',c.analyze(b'chart'))
        client.assert_called_with('127.0.0.1',11434,timeout=180)
        r.status=302
        with self.assertRaises(RuntimeError):
            c.analyze(b'chart')
