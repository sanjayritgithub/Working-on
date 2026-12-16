import test_booking as _test_setup
import tempfile,os,unittest
from unittest.mock import patch
import app
class TestSplit(unittest.TestCase):
 def test_split(self):
  with tempfile.TemporaryDirectory() as folder,patch.object(app,'db',folder+'/split.db'):
   with app.sqlite3.connect(app.db) as c:
    c.executescript("create table tickets(owner,seat,batch,state,price,until,token);create table extras(token,amount);create table shares(code,batch,amount,done default 0);insert into tickets values('a','D4','b','held',2400,9999999999,'t');insert into extras values('t',81);")
   a=app.app.test_client()
   with a.session_transaction() as s:s['uid']='a'
   links=a.post('/contributions',json=dict(batch='b',people=2)).json['shares']
   self.assertEqual([x['amount'] for x in links],[1241,1240])
   for i in [0,0,1]:
    self.assertTrue(a.post('/contributions',json=dict(code=links[i]['code'],confirm=True)).json['done'])
    with app.transaction() as c:self.assertEqual(c.execute("select state from tickets").fetchone()[0],['held','paid'][i])
