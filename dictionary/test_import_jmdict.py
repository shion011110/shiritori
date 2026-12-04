import gzip
import tempfile
import unittest
from pathlib import Path
from import_jmdict import rows, kana, quote, clean_headword


class ImportTests(unittest.TestCase):
    def test_common_noun_readings_survive_other_parts_of_speech(self):
        xml = """<JMdict>
        <entry><k_ele><keb>林檎</keb></k_ele><r_ele><reb>リンゴ</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><k_ele><keb>寝る</keb></k_ele><r_ele><reb>ね.る</reb></r_ele>
        <sense><pos>verb</pos></sense></entry>
        <entry><k_ele><keb>ネル</keb></k_ele><r_ele><reb>ねる</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><k_ele><keb>好き</keb></k_ele><r_ele><reb>すき</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><k_ele><keb>好き</keb></k_ele><r_ele><reb>すき</reb></r_ele>
        <sense><pos>adjectival nouns or quasi-adjectives (keiyodoshi)</pos></sense></entry>
        <entry><k_ele><keb>同じ</keb></k_ele><r_ele><reb>おなじ</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><k_ele><keb>〃</keb></k_ele><r_ele><reb>おなじ</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        <entry><k_ele><keb>東京</keb></k_ele><r_ele><reb>とうきょう</reb></r_ele>
        <sense><pos>proper noun</pos></sense></entry>
        <entry><k_ele><keb>変態</keb></k_ele><r_ele><reb>へんたい</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos><pos>verb</pos></sense></entry>
        <entry><k_ele><keb>編隊</keb></k_ele><r_ele><reb>へんたい</reb></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos></sense></entry>
        </JMdict>"""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.gz"
            with gzip.open(path, "wt", encoding="utf-8") as f:
                f.write(xml)
            result = set(rows(path))
        self.assertEqual(result, {("りんご", "林檎"), ("おなじ", "同じ"), ("ねる", "ネル"), ("すき", "好き"), ("へんたい", "変態"), ("へんたい", "編隊")})

    def test_reading_restriction(self):
        xml = """<JMdict>
        <entry><k_ele><keb>甲</keb></k_ele><k_ele><keb>乙</keb></k_ele>
        <r_ele><reb>こう</reb><re_restr>甲</re_restr></r_ele>
        <r_ele><reb>おつ</reb><re_restr>乙</re_restr></r_ele>
        <sense><pos>noun (common) (futsuumeishi)</pos><stagr>こう</stagr></sense>
        <sense><pos>verb</pos><stagr>おつ</stagr></sense></entry>
        </JMdict>"""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "restricted.gz"
            with gzip.open(path, "wt", encoding="utf-8") as f:
                f.write(xml)
            self.assertEqual(list(rows(path)), [("こう", "甲")])

    def test_normalization_and_symbols(self):
        self.assertEqual(kana("ｺｰﾋｰ"), "こーひー")
        self.assertEqual(quote("a'b"), "'a''b'")
        self.assertFalse(clean_headword("〃"))
        self.assertTrue(clean_headword("林檎"))


if __name__ == "__main__":
    unittest.main()
