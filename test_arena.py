import unittest
from test_booking import app,post

class ArenaTests(unittest.TestCase):
    def setUp(self):
        self.client=app.app.test_client()
        with app.transaction() as conn:
            conn.execute('delete from tickets')
            conn.execute('delete from previews')
        self.order=dict(show=0,reserved=True,seats=['119 · E7'])

    def test_protection(self):
        other=app.app.test_client()
        self.assertEqual(post(self.client,'preview',**self.order).json['seconds'],35)
        self.assertEqual(post(other,'hold',**self.order).status_code,409)
        self.assertEqual(post(self.client,'hold',quote=3499,**self.order).status_code,200)
        self.assertIn('119 · E7',post(other,'state',show=0,reserved=True).json['busy'])

    def test_price_and_layout(self):
        self.assertEqual(post(self.client,'hold',quote=1,**self.order).status_code,409)
        self.assertEqual(post(self.client,'hold',show=0,reserved=True,seats=['119 · E15']).status_code,400)
        self.assertEqual(post(self.client,'hold',show=0,seats=['119 · E7']).status_code,400)
