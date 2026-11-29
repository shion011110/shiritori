"""Convert official JMdict_e XML gzip to SQL. Run with trusted upstream file only.
Data: James William Breen and EDRDG, CC BY-SA 4.0.
https://www.edrdg.org/edrdg/licence.html
"""
import gzip
import sys
import re
import unicodedata
import xml.etree.ElementTree as ET

def kana(value):
    return ''.join(chr(ord(c)-96) if 'ァ' <= c <= 'ヶ' else c
                   for c in unicodedata.normalize('NFKC', value))

def quote(value):
    return "'" + value.replace("'", "''") + "'"

def rows(path):
    with gzip.open(path, 'rb') as f:
        context = ET.iterparse(f, events=('start', 'end'))
        _, root = next(context)
        for event, entry in context:
            if event != 'end':
                continue
            if entry.tag != 'entry':
                continue
            readings = entry.findall('r_ele')
            heads = [x.text for x in entry.findall('k_ele/keb')]
            previous = []
            for sense in entry.findall('sense'):
                pos = [x.text for x in sense.findall('pos')] or previous
                previous = pos
                if 'noun (common) (futsuumeishi)' not in pos:
                    continue
                if 'proper noun' in pos:
                    continue
                restricted_readings = [x.text for x in sense.findall('stagr')]
                restricted_heads = [x.text for x in sense.findall('stagk')]
                for reading in readings:
                    original = reading.findtext('reb', '')
                    normalized = kana(original)
                    if not re.fullmatch('[ぁ-ゖ][ぁ-ゖー]*', normalized):
                        continue
                    if restricted_readings and original not in restricted_readings:
                        continue
                    allowed = [x.text for x in reading.findall('re_restr')] or heads
                    if reading.find('re_nokanji') is not None:
                        allowed = [original]
                    for head in (allowed or [original]):
                        if restricted_heads and head not in restricted_heads:
                            continue
                        yield normalized, head
            root.remove(entry)
            entry.clear()

def main():
    source = 'JMdict:' + sys.argv[2]
    print('BEGIN;')
    print('SET LOCAL standard_conforming_strings = on;')
    print("DELETE FROM public.shiritori_dictionary WHERE source LIKE 'JMdict:%';")
    batch = []
    def flush():
        if batch:
            print('INSERT INTO public.shiritori_dictionary(reading,headword,category,source) VALUES '+','.join(batch)+' ON CONFLICT DO NOTHING;')
            batch.clear()
    for reading, head in rows(sys.argv[1]):
        batch.append('('+','.join(map(quote,(reading,head,'common_noun',source)))+')')
        if len(batch)>=500:
            flush()
    flush()
    print('COMMIT;')

if __name__ == '__main__':
    main()
