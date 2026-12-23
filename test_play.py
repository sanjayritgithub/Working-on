import unittest,os
from unittest.mock import patch
import play_reviews

class GooglePlay(unittest.TestCase):
    @patch.dict(os.environ,dict(GOOGLE_PLAY_MOVIES='{"Film":"movie123"}',SERPAPI_KEY='test'))
    @patch('play_reviews.urlopen')
    def test_movie(self,request):
        play_reviews.fetch.cache_clear()
        self.addCleanup(play_reviews.fetch.cache_clear)
        request.return_value.__enter__.return_value.read.return_value=b'{"product_info":{"title":"Film","rating":4.1},"reviews":[{"title":"Reviewer","snippet":"Sample","rating":4}]}'
        self.assertEqual(play_reviews.lookup('Film')['reviews'][0]['text'],'Sample')
        self.assertEqual(play_reviews.lookup('Film')['rating'],4.1)
        self.assertEqual(play_reviews.lookup('Other'),{})
        self.assertEqual(request.call_count,1)
    @patch.dict(os.environ,dict(GOOGLE_PLAY_MOVIES='{"Film":"movie123"}',SERPAPI_KEY='test'))
    @patch('play_reviews.fetch',return_value={'title':'Different film'})
    def test_mismatch(self,get):
        self.assertEqual(play_reviews.lookup('Film'),{})
