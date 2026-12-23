import os,unittest
from unittest.mock import patch
from test_booking import app,post
from enrichment import match_movie

class Selection(unittest.TestCase):
    def setUp(self):
        self.a=app.app.test_client()
        self.b=app.app.test_client()
        with app.transaction() as c:
            c.execute('delete from previews')
            c.execute('delete from tickets')

    def test_preview_and_confirm(self):
        self.assertEqual(post(self.a,'preview',seats=['A2']).json['seconds'],35)
        self.assertIn('A2',post(self.b,'state').json['busy'])
        self.assertNotIn('A2',post(self.a,'state').json['busy'])
        self.assertEqual(post(self.b,'hold',seats=['A2']).status_code,409)
        self.assertEqual(post(self.a,'hold',seats=['A2']).status_code,200)

    def test_expiry(self):
        post(self.a,'preview',seats=['A2'])
        with app.transaction() as c:c.execute('update previews set expires=0')
        self.assertEqual(post(self.b,'hold',seats=['A2']).status_code,200)

    def test_release(self):
        post(self.a,'preview',seats=['A2'])
        post(self.a,'preview',seats=[])
        self.assertEqual(post(self.b,'hold',seats=['A2']).status_code,200)

    @patch.dict(os.environ,dict(DYNAMIC_PRICING='1',SEAT_FEE='20',FEE_TAX_PERCENT='10'))
    def test_quote(self):
        self.assertEqual(post(self.a,'state').json['automatic'],10)
        self.assertEqual(post(self.a,'hold',seats=['A2'],quote=1).status_code,409)
        price=app.events[8]['seats']['A2']['price']*90//100+22
        self.assertEqual(post(self.a,'hold',seats=['A2'],quote=price).status_code,200)

    def test_late_refund_private(self):
        batch=post(self.a,'hold',seats=['A2']).json['batch']
        with app.transaction() as c:
            c.execute('insert into late_captures values(?,?)',(batch,batch))
            c.execute("insert into refunds values(?,?,5000,null,'pending',0)",(batch,batch))
        self.assertEqual(post(self.b,'state',batch=batch).json['refunds'],[])
        self.assertTrue(post(self.a,'state',batch=batch).json['refunds'][0]['late'])

    @patch.dict(os.environ,dict(TMDB_TOKEN='sample'))
    @patch('enrichment.download')
    def test_ambiguous(self,get):
        item=dict(title='Film',id=4,original_language='kn',release_date='2025-01-01')
        get.return_value={'results':[item]}
        x=dict(title='Film',language='kn',year=2025)
        self.assertEqual(match_movie(x),4)
        get.return_value['results'].append(dict(item,id=5))
        self.assertIsNone(match_movie(x))
