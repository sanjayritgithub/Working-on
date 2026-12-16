import unittest
from test_booking import post,app
import organizer
class PilotV3(unittest.TestCase):
    def test_pdf(self):
        with app.transaction() as c:
            for table in ('tickets','line','closed'):c.execute('delete from '+table)
        a,b=app.app.test_client(),app.app.test_client()
        batch=post(a,'hold',seats=['B3'],parking=True).json['batch']
        ticket=post(a,'state').json['mine'][0]
        path='/receipt/'+ticket['token']
        self.assertEqual(a.get(path).status_code,404)
        self.assertEqual(post(a,'pay',batch=batch).status_code,200)
        self.assertTrue(a.get(path).data.startswith(b'%PDF'))
        self.assertEqual(b.get(path).status_code,404)
    def test_console(self):
        c=organizer.console.test_client()
        login=('analyst',organizer.reader)
        self.assertEqual(c.get('/sales.csv').status_code,401)
        self.assertIn(b'Show ID',c.get('/sales.csv',auth=login).data)
        self.assertNotIn(organizer.key.encode(),c.get('/',auth=login).data)
        self.assertEqual(c.post('/',auth=login).status_code,403)
        for model in [0,1,3]:
            x=next(s for s in app.events if s['model']==model)
            self.assertEqual(c.get('/map/'+str(x['id']),auth=login).status_code,200)
    def test_film_draft(self):
        c=organizer.console.test_client()
        login=('organizer',organizer.key)
        self.assertEqual(c.get('/programs',auth=login).status_code,200)
        data=dict(city='Bengaluru',title='Pilot Film',venue='Pilot Cinema',starts='2027-06-15T11:00',plan='1',base=260,csrf=organizer.key)
        self.assertEqual(c.post('/programs',auth=login,data=data).status_code,302)
        self.assertIn(b'Pilot Film',c.get('/programs',auth=login).data)
        with app.transaction() as db:db.execute('delete from programs')
