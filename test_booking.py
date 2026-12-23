import os
os.environ.update(SV_ENV='local',SV_TESTING='1',DATABASE_URL=os.environ.get('SV_EMPTY_TEST_DB',''),REDIS_URL=os.environ.get('SV_TEST_REDIS',''),PAYMENTS='demo',DYNAMIC_PRICING='0',DELIVERY='terminal')
import tempfile,os,unittest
from concurrent.futures import ThreadPoolExecutor
tmp=tempfile.TemporaryDirectory()
os.environ['SEAT_DB']=tmp.name+'/test.db'
import app

def post(client,action,**data):
    data.setdefault('show',8)
    data['show']=app.events[data['show']]['id']
    return client.post('/api/'+action,json=data)
class Tests(unittest.TestCase):
    def setUp(self):
        self.c=app.app.test_client()
        with app.transaction() as con: con.execute('delete from tickets')
    def test_race(self):
        def reserve(_):return post(app.app.test_client(),'hold',seats=['A2']).status_code
        with ThreadPoolExecutor(12) as pool:
            results=list(pool.map(reserve,range(40)))
        self.assertEqual(results.count(200),1)
        self.assertEqual(results.count(409),39)
    def test_qr(self):
        c=self.c
        b=post(c,'hold',seats=['A2']).json['batch']
        self.assertEqual(post(app.app.test_client(),'pay',batch=b).status_code,409)
        for _ in range(2): self.assertTrue(post(c,'pay',batch=b).json['ok'])
        t=post(c,'state').json['mine'][0]['token']
        self.assertEqual(c.get('/qr/'+t).status_code,200)
        self.assertEqual(post(c,'scan',token=t).status_code,404)
    def test_expiry(self):
        b=post(self.c,'hold',seats=['A3']).json['batch']
        with app.transaction() as con:con.execute('update tickets set until=0')
        self.assertEqual(post(self.c,'pay',batch=b).status_code,409)
        self.assertFalse(post(self.c,'state').json['busy'])
    def test_atomic(self):
        post(self.c,'hold',seats=['A2'])
        self.assertEqual(post(self.c,'hold',seats=['A3','A2']).status_code,409)
        self.assertEqual(post(self.c,'state').json['busy'],['A2'])
    def test_cancel(self):
        b=post(self.c,'hold',seats=['A2']).json['batch']
        post(self.c,'pay',batch=b)
        t=post(self.c,'state').json['mine'][0]['token']
        post(self.c,'cancel',token=t)
        self.assertFalse(post(self.c,'state').json['busy'])

from unittest.mock import patch
from catalog import events
class Accounts(unittest.TestCase):
    def test_inventory(self):
        self.assertIn('A10',events[8]['seats'])
        client=app.app.test_client()
        self.assertEqual(post(client,'hold',seats=['A10']).status_code,200)
        for show in [9,220]:
            self.assertNotIn('A10',post(client,'state',show=show).json['busy'])
    def test_signup_reset(self):
        for contact in ['demo@example.com','9876543210']:
            with self.subTest(contact=contact),patch('accounts.deliver') as delivery:
                a=app.app.test_client()
                b=app.app.test_client()
                data=dict(contact=contact,purpose='signup',password='sample-password')
                post(a,'hold',seats=['A5'],show=12)
                def call(client,action,**overrides):
                    return client.post('/account/'+action,json={**data,**overrides})
                self.assertEqual(call(a,'send').status_code,200)
                code=delivery.call_args.args[1]
                self.assertEqual(call(a,'verify',code='bad').status_code,400)
                self.assertEqual(call(a,'verify',code=code).status_code,200)
                self.assertEqual(call(a,'verify',code=code).status_code,400)
                self.assertEqual(call(b,'login').status_code,200)
                self.assertEqual(call(a,'send',purpose='reset').status_code,200)
                self.assertEqual(call(a,'verify',purpose='reset',code=delivery.call_args.args[1],password='changed-password').status_code,200)
                self.assertIsNone(b.get('/account').json['contact'])
                self.assertEqual(call(b,'login').status_code,401)
                self.assertEqual(call(b,'login',password='changed-password').status_code,200)
                call(a,'logout')
                self.assertIsNone(a.get('/account').json['contact'])

class Layouts(unittest.TestCase):
    def test_map(self):
        from catalog import layouts, CITIES, HALLS
        self.assertEqual(len(CITIES),20)
        self.assertEqual(len(HALLS),8)
        for layout in layouts[1:]:
            for key,s in layout.items():
                self.assertEqual(key,s['row']+str(s['c']+1))
        self.assertEqual(len(set((s['city'],s['venue'],s['when'],s['title']) for s in events)),len(events))

class Standing(unittest.TestCase):
    def test_zone(self):
        c=app.app.test_client()
        def request(action,**kw):return post(c,action,show=0,**kw)
        self.assertEqual(request('hold',seats=['A1']).status_code,400)
        before=request('state').json['remaining']['Fan pit']
        b=request('hold',zone='Fan pit',quantity=3).json['batch']
        self.assertEqual(request('state').json['remaining']['Fan pit'],before-3)
        self.assertEqual(request('hold',zone='Silver',quantity=18).status_code,409)
        request('release',batch=b)
        self.assertEqual(request('state').json['remaining']['Fan pit'],before)
    def test_final_pass(self):
        with patch.dict(events[1]['seats']['General'],capacity=1):
            def reserve(_):return post(app.app.test_client(),'hold',show=1,zone='General',quantity=1).status_code
            with ThreadPoolExecutor(6) as pool:self.assertEqual(list(pool.map(reserve,range(12))).count(200),1)
    def test_access(self):
        for contact in ['otp@example.com','9123456789']:
            with patch('accounts.deliver') as send:
                uids=[]
                for _ in range(2):
                    c=app.app.test_client()
                    data=dict(contact=contact,purpose='access')
                    c.post('/account/send',json=data)
                    data['code']=send.call_args.args[1]
                    self.assertEqual(c.post('/account/verify',json=data).status_code,200)
                    self.assertEqual(c.post('/account/verify',json=data).status_code,400)
                    with c.session_transaction() as s:uids.append(s['uid'])
                self.assertEqual(uids[0],uids[1])

class Integrated(unittest.TestCase):
    def setUp(self):
        self.client=app.app.test_client()
        with app.transaction() as c:
            for table in ['tickets','extras','line','closed']:c.execute('delete from '+table)
        self.i=next(i for i,x in enumerate(events) if x['kind']=='Cricket')
    def test_move_reissues_qr(self):
        c=self.client
        b=post(c,'hold',show=self.i,seats=['101-A1']).json['batch']
        post(c,'pay',batch=b)
        t=post(c,'state').json['mine'][0]
        self.assertEqual(post(c,'move',show=self.i+1,token=t['token']).status_code,200)
        self.assertEqual(c.get('/qr/'+t['token']).status_code,404)
        self.assertIn('101-A1',post(c,'state',show=self.i+1).json['busy'])
    def test_extras(self):
        c=self.client
        post(c,'hold',show=self.i,seats=['101-B3','101-B4'],snack=True,parking=True)
        self.assertEqual(sum(t['price'] for t in post(c,'state').json['mine']),5970)
    def test_queue(self):
        with patch.dict(os.environ,SALE_SLOTS='1'):
            c=app.app.test_client()
            self.assertEqual(post(self.client,'queue').json['position'],0)
            self.assertEqual(post(c,'queue').json['position'],1)
            post(self.client,'hold',seats=['B4'])
            self.assertEqual(post(c,'queue').json['position'],0)
    def test_console(self):
        import organizer
        c=organizer.console.test_client()
        self.assertEqual(c.get('/').status_code,401)
        login=('organizer',organizer.key)
        self.assertEqual(c.get('/',auth=login).status_code,200)
        c.post('/',auth=login,data=dict(id=events[8]['id'],csrf=organizer.key,action='pause'))
        self.assertEqual(post(self.client,'hold',seats=['C4']).status_code,409)
    def test_identity(self):
        from catalog import stable_id
        self.assertEqual([stable_id(x) for x in reversed(events)],[x['id'] for x in reversed(events)])
