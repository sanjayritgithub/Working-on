from unittest.mock import patch
import unittest,os,tempfile
from pathlib import Path
from dotenv import dotenv_values
from providers import combined
from launch import create,check
from contextlib import redirect_stdout
import io

class DeploymentTests(unittest.TestCase):
    @patch.dict(os.environ,{'TMDB_TOKEN':'example','FOOTBALL_DATA_TOKEN':'example'},clear=True)
    @patch('providers.matches')
    @patch('providers.download')
    def test_feed(self,get,sport):
        get.return_value={'results':[dict(id=1,title='Sample',poster_path='/movie.jpg')]}
        sport.return_value=[dict(score={'fullTime':{'home':1,'away':0}},status='IN_PLAY',
            utcDate='2027-01-01T10:00:00Z',homeTeam={'name':'Red'},awayTeam={'name':'Blue'},competition={'name':'Cup'})]
        result,status=combined(None)
        self.assertEqual(status,200)
        self.assertEqual(result['items'][1]['when'],'01 Jan 15:30 IST')
        self.assertIn('1 – 0',result['items'][1]['status'])
        self.assertIn('/w500/',result['items'][0]['poster'])
        sport.side_effect=TimeoutError
        result,status=combined(None)
        self.assertEqual(len(result['items']),1)
        self.assertEqual(result['failed'],['Football'])

    def test_setup(self):
        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            path=Path(tmp)/'.env.production'
            create('book.example.org',path)
            with self.assertRaises(FileExistsError):create('book.example.org',path)
            values=dotenv_values(path)
            self.assertEqual(path.stat().st_mode & 0o777,0o600)
            self.assertNotEqual(values['REDIS_PASSWORD'],values['POSTGRES_PASSWORD'])
            with self.assertRaises(RuntimeError):check(values)
            values.update({k:'test' for k in 'SMTP_HOST SMTP_USER SMTP_PASSWORD TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM RZP_SECRET RZP_WEBHOOK'.split()})
            values['RZP_ID']='rzp_test_example'
            check(values)
            values['PAYMENTS']='razorpay_live'
            with self.assertRaises(RuntimeError):check(values)
