from test_booking import app,post
import unittest

class TestSplit(unittest.TestCase):
    def test_split(self):
        with app.transaction() as c:
            for table in ('tickets','extras','line','closed','shares'):
                c.execute('delete from '+table)
        a=app.app.test_client()
        b=post(a,'hold',seats=['A2']).json['batch']
        with app.transaction() as c:
            c.execute('update tickets set price=2400 where batch=?',(b,))
            c.execute("insert into extras(token,amount,description) select token,81,'Juice' from tickets where batch=?",(b,))
        links=a.post('/contributions',json=dict(batch=b,people=2)).json['shares']
        self.assertEqual(sorted(x['amount'] for x in links),[1240,1241])
        for i in [0,0,1]:
            self.assertTrue(a.post('/contributions',json=dict(code=links[i]['code'],confirm=True)).json['done'])
            self.assertEqual(post(a,'state').json['mine'][0]['state'],['held','paid'][i])
