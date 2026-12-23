import json,unittest,os
from unittest.mock import patch
from pathlib import Path
import venue_data,usability,readiness

class Ops(unittest.TestCase):
    def setUp(self):
        self.items=json.loads(Path('venues.example.json').read_text())
    def test_geometry(self):
        a,b=venue_data.validate(self.items)
        self.assertEqual(len(a),1)
        self.assertEqual(len(b),1)
        self.assertNotIn('source',next(iter(b.values())))
    def test_bounds(self):
        self.items[0]['geometry']['rise']=-1
        with self.assertRaises(ValueError):venue_data.validate(self.items)
    def test_local_model(self):
        self.items[1]['geometry']['glb']='https://example.com/arena.glb'
        with self.assertRaises(ValueError):venue_data.validate(self.items)
    def test_observations(self):
        item=dict(device='mobile',task='preview',participant_code='P01',seconds=32,completed=1,ease_1_to_5=4)
        self.assertEqual(list(usability.report([item]))[0][3],100)
        with self.assertRaises(ValueError):list(usability.report([item,item]))
    @patch.dict(os.environ,dict(TMDB_TOKEN='sample',TMDB_IDS='{"Film":42}'))
    @patch('providers.movies',return_value=[])
    @patch('enrichment.movie_info',return_value={'poster':'test'})
    @patch('enrichment.download',return_value={'title':'Wrong'})
    @patch('builtins.print')
    def test_title(self,*args):
        with self.assertRaises(SystemExit):readiness.movies()
