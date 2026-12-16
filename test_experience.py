import os, time, unittest
from unittest.mock import patch
from flask import Flask
import enrichment, passes

class ContentTests(unittest.TestCase):
    def setUp(self):
        app=Flask(__name__)
        enrichment.register_content(app,{1:dict(kind='Movie',title='Sample')})
        self.client=app.test_client()

    def test_missing_provider(self):
        with patch.dict(os.environ,{},clear=True):
            self.assertFalse(self.client.get('/discover/listings').json['configured'])
            self.assertEqual(self.client.get('/discover/movie/1').json,{})
            self.assertEqual(passes.platforms(),[])

    @patch.dict(os.environ,dict(LISTINGS_URL='https://example.org/listings'))
    @patch('enrichment.download')
    def test_current_fixtures(self,get):
        item=dict(title='Match',kind='Sport',city='Bengaluru',ends=time.time()+60,
                  venue='Arena',when='Today',status='Live',url='https://example.org/game')
        get.return_value={'items':[item,dict(item,ends=0),dict(item,url='javascript:bad')]}
        data=self.client.get('/discover/listings').json
        self.assertEqual(len(data['items']),1)
        self.assertEqual(data['items'][0]['title'],'Match')
        self.assertNotIn('token',data['items'][0])

    @patch.dict(os.environ,dict(TMDB_TOKEN='example',TMDB_IDS='{"Sample":42}'))
    @patch('enrichment.download')
    def test_movie(self,get):
        trailer=dict(site='YouTube',type='Trailer',official=True,key='abcdefghijk')
        get.return_value=dict(videos=dict(results=[dict(trailer,official=False,key='12345678901'),trailer]),
          credits=dict(cast=[dict(name='Lead')]),reviews=dict(results=[dict(author='A',content='Good')]),
          vote_average=8,vote_count=9,poster_path='/test.jpg')
        data=self.client.get('/discover/movie/1').json
        self.assertEqual(data['cast'],['Lead'])
        self.assertTrue(data['trailer'].endswith('abcdefghijk'))
        self.assertEqual(data['reviews'][0]['text'],'Good')
        self.assertEqual(data['rating'],8)
        self.assertEqual(self.client.get('/discover/movie/9').status_code,404)

    @patch.dict(os.environ,dict(LISTINGS_URL='https://example.org/listings'))
    @patch('enrichment.download',side_effect=TimeoutError)
    def test_offline(self,get):
        self.assertEqual(self.client.get('/discover/listings').status_code,503)
