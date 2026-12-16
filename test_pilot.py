import unittest
from test_booking import post,app
class Availability(unittest.TestCase):
    def test_customer_view(self):
        with app.transaction() as c:
            for table in ('tickets','line','closed'):c.execute('delete from '+table)
        a,b=app.app.test_client(),app.app.test_client()
        batch=post(a,'hold',seats=['A3']).json['batch']
        s=post(b,'state').json
        self.assertEqual(s['held'],['A3'])
        self.assertFalse(s['mine'])
        self.assertEqual(post(a,'pay',batch=batch).status_code,200)
        s=post(b,'state').json
        self.assertEqual(s['booked'],['A3'])
        self.assertFalse(s['held'])
        self.assertEqual(post(b,'hold',seats=['A3']).status_code,409)
