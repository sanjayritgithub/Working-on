import unittest,os
from unittest.mock import patch
from test_booking import app,post

class VenueBookings(unittest.TestCase):
    def setUp(self):
        self.a=app.app.test_client()
        self.b=app.app.test_client()
        self.game=next(i for i,x in enumerate(app.events) if x['model']>=3)
        with app.transaction() as c:
            c.execute('delete from previews')
            c.execute('delete from tickets')

    def test_twenty(self):
        seats=list(app.events[8]['seats'])[:21]
        self.assertEqual(post(self.a,'hold',seats=seats).status_code,400)
        self.assertEqual(post(self.a,'preview',seats=seats[:20]).status_code,200)
        self.assertEqual(post(self.a,'hold',seats=seats[:20]).status_code,200)
        self.assertEqual(post(self.a,'hold',seats=seats[20:]).status_code,409)

    def test_zone(self):
        zone='Fan pit'
        before=post(self.b,'state',show=0).json['remaining'][zone]
        self.assertEqual(post(self.a,'preview',show=0,zone=zone,quantity=10).status_code,200)
        self.assertEqual(post(self.b,'state',show=0).json['remaining'][zone],before-10)
        self.assertEqual(post(self.a,'hold',show=0,zone=zone,quantity=10).status_code,200)
        self.assertEqual(post(self.b,'state',show=0).json['remaining'][zone],before-10)

    @patch.dict(os.environ,dict(DYNAMIC_PRICING='1',SEAT_FEE='25',FEE_TAX_PERCENT='0'))
    def test_sports(self):
        game=app.events[self.game]
        prices=self.a.get('/fixture/'+str(game['id'])).json['prices']
        seat=next(iter(prices))
        payload=dict(show=self.game,seats=[seat])
        self.assertEqual(post(self.a,'preview',**payload).status_code,200)
        self.assertEqual(post(self.b,'hold',**payload).status_code,409)
        self.assertEqual(post(self.a,'hold',quote=1,**payload).status_code,409)
        self.assertEqual(post(self.a,'hold',quote=prices[seat]*90//100+25,**payload).status_code,200)

    def test_separate_charges(self):
        batch=post(self.a,'hold',seats=['A1','A2'],snack=True).json['batch']
        self.assertEqual(post(self.b,'separate',batch=batch).status_code,409)
        with patch.dict(os.environ,PAYMENTS='razorpay_test',RZP_ID='rzp_test_mock'):
            self.assertEqual(post(self.a,'separate',batch=batch).status_code,200)
            state=post(self.a,'state',batch=batch).json
            self.assertEqual(len(state['siblings']),2)
            self.assertEqual(post(self.b,'state',batch=batch).json['siblings'],[])
            with patch('commerce.call',side_effect=[{'id':'order_1'},{'id':'order_2'}]):
                amounts=[self.a.post('/checkout',json={'batch':b}).json['amount'] for b in state['siblings']]
            self.assertEqual(sum(amounts),100*sum(t['price'] for t in state['mine']))
            self.assertEqual(post(self.a,'separate',batch=batch).status_code,409)

    def test_upgrade(self):
        key=min(app.events[8]['seats'],key=lambda k:app.events[8]['seats'][k]['price'])
        b=post(self.a,'hold',seats=[key]).json['batch']
        post(self.a,'pay',batch=b)
        t=post(self.a,'state').json['mine'][0]
        diff,seat=post(self.a,'upgrade',token=t['token']).json['options'][0]
        self.assertEqual(post(self.a,'upgrade',token=t['token'],difference=diff,seat=seat).status_code,200)
        self.assertNotEqual(t['token'],post(self.a,'state').json['mine'][0]['token'])
        with patch.dict(os.environ,PAYMENTS='razorpay_test'):
            self.assertEqual(post(self.a,'upgrade',token=t['token']).status_code,403)
