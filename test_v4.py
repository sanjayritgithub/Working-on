from test_booking import app,post
import unittest

class Discovery(unittest.TestCase):
    def setUp(self):
        self.client=app.app.test_client()
        with app.transaction() as c:
            for table in ('line','tickets','closed'):
                c.execute('delete from '+table)

    def test_trending_counts_paid_only(self):
        client=self.client
        b=post(client,'hold',seats=['A2','A3']).json['batch']
        self.assertEqual(client.get('/api/trending').json,{})
        post(client,'pay',batch=b)
        self.assertEqual(client.get('/api/trending').json,{str(app.events[8]['id']):2})
        with app.transaction() as c:c.execute('update tickets set until=1')
        self.assertEqual(client.get('/api/trending').json,{})

    def test_ticket_owner(self):
        client=self.client
        batch=post(client,'hold',seats=['A3']).json['batch']
        token=post(client,'state').json['mine'][0]['token']
        path='/qr/'+token
        self.assertEqual(client.get(path).status_code,404)
        post(client,'pay',batch=batch)
        self.assertEqual(client.get(path).mimetype,'image/svg+xml')
        self.assertEqual(app.app.test_client().get(path).status_code,404)
