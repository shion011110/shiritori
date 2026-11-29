import gzip
import tempfile
import unittest
from pathlib import Path
from import_jmdict import rows, kana, quote

class ImportTests(unittest.TestCase):
    def test_readings_and_parts_of_speech(self):
        xml = """<JMdict>
        <entry><k_ele><keb>林檎</keb></k_ele><r_ele><reb>リンゴ</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><r_ele><reb>はしる</reb></r_ele><sense><pos>verb</pos></sense></entry>
        <entry><r_ele><reb>とうきょう</reb></r_ele><sense><pos>proper noun</pos></sense></entry>
        </JMdict>"""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.gz"
            with gzip.open(path, "wt", encoding="utf-8") as f:
                f.write(xml)
            self.assertEqual(list(rows(path)), [("りんご", "林檎")])

    def test_normalization(self):
        self.assertEqual(kana("ｺｰﾋｰ"), "こーひー")
        self.assertEqual(quote("a'b"), "'a''b'")

if __name__ == "__main__":
    unittest.main()
