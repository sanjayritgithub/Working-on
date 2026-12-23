from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from reconcile_payments import read,compare
from audit_venues import check_photo

class Evidence(unittest.TestCase):
    def test_refund_difference(self):
        self.assertEqual(compare({'A':(100,0),'B':(200,0)},{'A':(100,50),'C':(100,0)}),
            dict(amount_mismatch=1,local_only=1,provider_only=1))

    def test_duplicate_payment(self):
        with TemporaryDirectory() as tmp:
            f=Path(tmp)/'test.csv'
            f.write_text('payment_id,captured_paise,refunded_paise,currency\na,500,250,INR\n')
            self.assertEqual(read(f),{'a':(500,250)})
            f.write_text(f.read_text()+'a,500,250,INR\n')
            with self.assertRaises(ValueError):read(f)

    def test_photo(self):
        from PIL import Image
        with TemporaryDirectory() as tmp:
            root=Path(tmp).resolve()
            folder=root/'static/photos'
            folder.mkdir(parents=True)
            photo=dict(file='/static/photos/example.jpg',date='2020-02-02',credit='fixture',cleared=True)
            for size in [(800,600),(1920,1080)]:
                Image.new('RGB',size).save(folder/'example.jpg')
                if size[0]<1920:
                    with self.assertRaises(ValueError):check_photo(photo,root)
                else:check_photo(photo,root)
            with self.assertRaises(ValueError):check_photo(dict(photo,cleared=False),root)
