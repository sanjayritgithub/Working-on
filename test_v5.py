import os,unittest
from unittest.mock import patch
from test_booking import app,post
import v5

class Upgrade(unittest.TestCase):
    def setUp(self):
        self.c=app.app.test_client()
        with app.transaction() as c:c.execute('delete from tickets')

    @patch.dict(os.environ,dict(SEAT_FEE='20',FEE_TAX_PERCENT='18',OFFER_PERCENT='10',OFFER_CODE='FILM10'))
    def test_checkout(self):
        self.assertEqual(post(self.c,'hold',seats=['A2'],promo='unknown').status_code,400)
        hold=post(self.c,'hold',seats=['A2'],promo='film10',drinks=1).json
        row=post(self.c,'state').json['mine'][0]
        base=app.events[8]['seats']['A2']['price']
        self.assertEqual(row['price'],base*90//100+24+80)
        self.assertEqual(row['tax'],4)
        url='/calendar/'+row['token']
        self.assertEqual(self.c.get(url).status_code,404)
        post(self.c,'pay',batch=hold['batch'])
        self.assertIn(b'BEGIN:VALARM',self.c.get(url).data)
        self.assertEqual(app.app.test_client().get(url).status_code,404)
        self.assertEqual(self.c.post('/notices/'+row['token'],json={}).status_code,403)

    def test_dates(self):
        self.assertTrue(all(v5.starts(x)>0 for x in app.events))
    def test_bounds(self):
        with patch.dict(os.environ,OFFER_PERCENT='104'):
            self.assertRaises(ValueError,v5.policy)
