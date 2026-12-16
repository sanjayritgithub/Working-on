import unittest,json,hmac,os,secrets
from unittest.mock import patch
from test_booking import app,post
import commerce
class Checkout(unittest.TestCase):
    def setUp(self):
        self.c=app.app.test_client()
        with app.transaction() as c:
            for table in ['tickets','extras','orders','refunds','closed','line']:c.execute('delete from '+table)
        self.env=patch.dict(os.environ,PAYMENTS='razorpay_test',RZP_ID='rzp_test_dev',RZP_WEBHOOK='mock',GATE_KEY='x'*24)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.b=post(self.c,'hold',seats=['A2'],snack=True).json['batch']
        with patch('commerce.call',return_value=dict(id='order_mock')):
            order=self.c.post('/checkout',json={'batch':self.b}).json
        self.p=dict(id='pay_mock',order_id='order_mock',amount=order['amount'],currency='INR',status='captured')
    def hook(self):
        raw=json.dumps(dict(event='payment.captured',payload={'payment':{'entity':self.p}})).encode()
        return self.c.post('/payment-hook',data=raw,content_type='application/json',headers={'X-Razorpay-Signature':hmac.digest(b'mock',raw,'sha256').hex()})
    def mine(self):return post(self.c,'state').json['mine'][0]
    def test_verify(self):
        self.assertEqual(post(self.c,'pay',batch=self.b).status_code,403)
        self.assertEqual(self.c.post('/contributions',json={}).status_code,403)
        self.assertEqual(self.c.post('/payment-hook',json={}).status_code,403)
        self.p['amount']+=1
        self.assertEqual(self.hook().status_code,400)
        self.assertEqual(self.mine()['state'],'held')
    def test_retry(self):
        with patch('commerce.call',return_value={'items':[self.p]}):commerce.recover(app.transaction)
        self.assertEqual(self.mine()['state'],'paid')
    def test_refund(self):
        for _ in range(2):self.assertEqual(self.hook().status_code,200)
        t=self.mine()
        self.assertEqual(t['price']*100,self.p['amount'])
        self.assertTrue(self.c.post('/ticket/refund',json={'token':t['token']}).json['ok'])
        self.assertEqual(self.mine()['state'],'refunding')
        with patch('commerce.call',return_value={'status':'processed'}):commerce.recover(app.transaction)
        self.assertEqual(self.mine()['state'],'refunded')
    def test_late(self):
        post(self.c,'release',batch=self.b)
        self.hook();self.hook()
        with app.transaction() as c:self.assertEqual(c.execute('select count(*) from refunds').fetchone()[0],1)
    def test_gate(self):
        self.hook()
        t=self.mine()
        data=dict(show=t['show'],token=t['token'])
        self.assertEqual(self.c.post('/ticket/scan',json=data).status_code,403)
        for expected in (200,409):
            self.assertEqual(self.c.post('/ticket/scan',json=data,headers={'X-Gate-Key':'x'*24}).status_code,expected)
    def test_transfer(self):
        self.hook()
        token=self.mine()['token']
        uid=secrets.token_hex(16)
        contact=uid+'@example.org'
        with app.transaction() as c:c.execute("insert into users values(?,?,null,1)",(contact,uid))
        with self.c.session_transaction() as s:
            s['contact']='sender@example.org';s['epoch']=1
            with app.transaction() as c:c.execute("insert into users values(?,?,null,1)",(s['uid']+'@example.org',s['uid']))
        self.assertTrue(self.c.post('/ticket/transfer',json=dict(contact=contact,token=token)).json['ok'])
        self.assertEqual(self.c.get('/qr/'+token).status_code,404)
        with app.transaction() as c:self.assertNotEqual(c.execute('select token from tickets where owner=?',(uid,)).fetchone()[0],token)
    def test_discount(self):
        with patch.dict(os.environ,DYNAMIC_PRICING='1'):
            self.assertEqual(post(self.c,'hold',seats=['A3']).status_code,200)
        t=next(x for x in post(self.c,'state').json['mine'] if x['seat']=='A3')
        self.assertEqual(t['price'],app.events[8]['seats']['A3']['price']*90//100)
