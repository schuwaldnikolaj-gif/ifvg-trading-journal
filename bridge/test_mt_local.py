from types import SimpleNamespace as Record
from unittest import TestCase
from unittest.mock import Mock
from mt_local import snapshot


class TestMT(TestCase):
    def setUp(self):
        self.mt=Mock(DEAL_TYPE_BUY=0,DEAL_TYPE_SELL=1,DEAL_ENTRY_IN=0,DEAL_ENTRY_OUT=1,DEAL_ENTRY_OUT_BY=3)
        self.mt.account_info.return_value=Record(server='Demo',login=42,currency='USD')
        self.mt.terminal_info.return_value=Record(connected=True)
        self.a=Record(position_id=3,time_msc=1700000000000,ticket=1,volume=.2,type=0,entry=0,
                      commission=-2,fee=0,profit=0,swap=0,symbol='XAUUSD',price=2000)
        self.b=Record(position_id=3,time_msc=1700000010000,ticket=2,volume=.1,type=1,entry=1,
                      commission=-1,fee=-.2,profit=30,swap=-.3,symbol='XAUUSD',price=2003)

    def test_partial_duplicate(self):
        self.mt.history_deals_get.return_value=[self.b,self.a,self.a,self.b]
        feed=snapshot(self.mt,'MT5:Demo:42')
        self.assertEqual(len(feed['rows']),1)
        row=feed['rows'][0]
        self.assertEqual((row[3],float(row[8]),float(row[9])),('0.1',27.5,2.2))
        self.mt.shutdown.assert_called_once()

    def test_wrong_account(self):
        with self.assertRaises(ValueError):
            snapshot(self.mt,'MT5:Other:42')
        self.mt.history_deals_get.assert_not_called()

    def test_switched_server(self):
        self.mt.account_info.side_effect=[self.mt.account_info.return_value,Record(server='Other',login=42)]
        with self.assertRaises(ValueError):
            snapshot(self.mt)

    def test_missing_entry(self):
        self.mt.history_deals_get.return_value=[self.b]
        feed=snapshot(self.mt)
        self.assertEqual((feed['skipped'],feed['rows']),(1,[]))

    def test_open(self):
        self.mt.history_deals_get.return_value=[self.a]
        self.assertEqual(snapshot(self.mt)['rows'],[])

    def test_broker_ahead(self):
        import time
        from datetime import datetime
        now=int(time.time())
        self.a.time_msc=(now+7190)*1000
        self.b.time_msc=(now+7200)*1000
        self.mt.history_deals_get.side_effect=lambda start,end: [self.a,self.b] if end.timestamp()>=now+7200 else []
        row=snapshot(self.mt,minutes=120)['rows'][0]
        self.assertEqual(datetime.fromisoformat(row[7]).timestamp(),now)
        self.assertEqual(snapshot(self.mt)['rows'][0][10],row[10])
        with self.assertRaises(ValueError):
            snapshot(self.mt,minutes=900)
