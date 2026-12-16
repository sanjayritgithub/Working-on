import os,tempfile,sqlite3,unittest
from unittest.mock import patch
from test_booking import app,post
from runtime import validate
import delivery,commerce,migrate

class Release(unittest.TestCase):
    def test_live_guard(self):
        with patch.dict(os.environ,dict(PAYMENTS='razorpay_live'),clear=True):
            with self.assertRaises(RuntimeError):validate()
        with patch.dict(os.environ,dict(PAYMENTS='razorpay_live',SV_ENV='production',ALLOW_LIVE='YES',
             DATABASE_URL='postgresql://db',REDIS_URL='redis://cache',GATE_KEY='x'*32,
             DELIVERY='provider',PUBLIC_ORIGIN='https://example.org',RZP_ID='rzp_live_mock',
             **{k:'mock' for k in 'RZP_SECRET RZP_WEBHOOK SMTP_HOST SMTP_USER SMTP_PASSWORD TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM'.split()}),clear=True):
            self.assertTrue(validate())
            self.assertTrue(commerce.gateway())
            os.environ['RZP_ID']='rzp_test_mock'
            with self.assertRaises(RuntimeError):validate()
    def test_providers(self):
        with patch.dict(os.environ,DELIVERY='provider',SMTP_PORT='587',SMTP_HOST='localhost',SMTP_PASSWORD='mock',SMTP_USER='test@example.com',TWILIO_ACCOUNT_SID='mock',TWILIO_FROM='+10000000000',TWILIO_AUTH_TOKEN='mock'):
            with patch('delivery.smtplib.SMTP') as mail,patch('delivery.urlopen') as sms:
                delivery.deliver('example@example.com','123456')
                mail.return_value.__enter__.return_value.starttls.assert_called_once()
                mail.return_value.__enter__.return_value.send_message.assert_called_once()
                delivery.deliver('+919000000000','123456')
                sms.assert_called_once()
    def test_delivery_failure(self):
        with patch('accounts.deliver',side_effect=OSError):
            r=app.app.test_client().post('/account/send',json={'purpose':'access','contact':'offline@example.com'})
            self.assertEqual(r.status_code,503)
        with app.transaction() as c:
            self.assertFalse(c.execute("select 1 from codes where contact='offline@example.com'").fetchone())
    def test_import(self):
        with app.transaction() as c:
            for table in migrate.TABLES:c.execute('delete from '+table)
        with tempfile.TemporaryDirectory() as d:
            path=d+'/legacy.db'
            with sqlite3.connect(path) as src:
                src.execute('create table tickets(token,batch,owner,show,seat,price,state,until)')
                src.execute("insert into tickets values('token','batch','owner',?,'A2',500,'paid',0)",(app.events[8]['id'],))
            self.assertEqual(migrate.transfer(path,app.transaction)['tickets'],1)
            self.assertEqual(migrate.transfer(path,app.transaction,True)['tickets'],1)
            with self.assertRaises(ValueError):migrate.transfer(path,app.transaction,True)
            with app.transaction() as c:self.assertEqual(c.execute('select state from tickets').fetchone()[0],'paid')
