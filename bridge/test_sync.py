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
