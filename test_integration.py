import unittest
from test_booking import app,post

class IntegratedFlow(unittest.TestCase):
    def setUp(self):
        self.client=app.app.test_client()
        with app.transaction() as db:
            for table in ('tickets','closed','line'):db.execute('delete from '+table)
    def test_dependencies(self):
        for path in ('next.js','checkout.js','photo.js','site.webmanifest','models/south.glb','loaders/GLTFLoader.js'):
            with self.client.get('/static/'+path) as result:self.assertEqual(result.status_code,200)
    def test_types(self):
        for key in ('batch','token'):
            self.assertEqual(post(self.client,'pay',**{key:[]}).status_code,400)
    def test_hold_clock_and_release(self):
        data=post(self.client,'hold',seats=['A2']).json
        self.assertTrue(295<data['until']-data['now']<=300)
        second=app.app.test_client()
        self.assertEqual(post(second,'release',batch=data['batch']).status_code,409)
        self.assertIn('A2',post(second,'state').json['held'])
        self.assertEqual(post(self.client,'release',batch=data['batch']).status_code,200)
        self.assertNotIn('A2',post(second,'state').json['busy'])
