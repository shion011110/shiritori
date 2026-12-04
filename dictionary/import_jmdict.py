"""Import JMdict headwords with at least one common-noun sense.

Data: JMdict / EDRDG, CC BY-SA 4.0.
https://www.edrdg.org/edrdg/licence.html
"""
import csv
import gzip
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

COMMON_NOUN = 'noun (common) (futsuumeishi)'
KANA_RE = re.compile(r'^[ぁ-ゖ][ぁ-ゖー]*$')


def kana(value):
    value = unicodedata.normalize('NFKC', value or '')
    return ''.join(chr(ord(c) - 96) if 'ァ' <= c <= 'ヶ' else c
                   for c in value)


def quote(value):
    return "'" + value.replace("'", "''") + "'"


def clean_headword(value):
    if not value:
        return False
    # Reject punctuation, symbols, whitespace, and control characters
    # (for example the ditto mark 〃), not merely non-kana readings.
    return all(unicodedata.category(ch)[0] not in ('P', 'S', 'Z', 'C')
               for ch in value)


def entries(path):
    with gzip.open(path, 'rb') as f:
        context = ET.iterparse(f, events=('start', 'end'))
        _, root = next(context)
        for event, entry in context:
            if event != 'end' or entry.tag != 'entry':
                continue
            yield entry
            root.remove(entry)
            entry.clear()


def sense_pos(senses):
    previous = []
    result = []
    for sense in senses:
        current = [x.text for x in sense.findall('pos') if x.text] or previous
        if current:
            previous = current
        result.append(current)
    return result


def rows(path):
    seen = set()
    for entry in entries(path):
        readings = entry.findall('r_ele')
        heads = [x.text for x in entry.findall('k_ele/keb') if x.text]
        senses = entry.findall('sense')
        for sense, pos in zip(senses, sense_pos(senses)):
            if COMMON_NOUN not in pos:
                continue
            restricted_heads = [x.text for x in sense.findall('stagk') if x.text]
            for reading in readings:
                original = reading.findtext('reb', '')
                normalized = kana(original)
                if not KANA_RE.fullmatch(normalized):
                    continue
                if not clean_headword(original):
                    continue
                if not applicable_reading_for_sense(sense, original):
                    continue
                allowed = [x.text for x in reading.findall('re_restr') if x.text] or heads
                if reading.find('re_nokanji') is not None:
                    allowed = [original]
                for head in (allowed or [original]):
                    if restricted_heads and head not in restricted_heads:
                        continue
                    if not clean_headword(head):
                        continue
                    key = (normalized, head)
                    if key not in seen:
                        seen.add(key)
                        yield normalized, head


def applicable_reading_for_sense(sense, original):
    restricted = [x.text for x in sense.findall('stagr') if x.text]
    return not restricted or original in restricted


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: import_jmdict.py JMdict_e.gz YYYY-MM-DD')
    source = 'JMdict:' + sys.argv[2]
    if len(sys.argv) > 3 and sys.argv[3] == '--csv':
        writer = csv.writer(sys.stdout, lineterminator='\n')
        writer.writerow(['reading', 'headword', 'category', 'source'])
        for reading, head in rows(sys.argv[1]):
            writer.writerow([reading, head, 'common_noun', source])
        return
    print('BEGIN;')
    print('SET LOCAL standard_conforming_strings = on;')
    print("DELETE FROM public.shiritori_dictionary_import WHERE source = " + quote(source) + ";")
    batch = []

    def flush():
        if batch:
            print('INSERT INTO public.shiritori_dictionary_import(reading,headword,category,source) VALUES '
                  + ','.join(batch) + ' ON CONFLICT DO NOTHING;')
            batch.clear()

    for reading, head in rows(sys.argv[1]):
        batch.append('(' + ','.join(map(quote, (reading, head, 'common_noun', source))) + ')')
        if len(batch) >= 500:
            flush()
    flush()
    print('SELECT public.shiritori_refresh_dictionary(' + quote(source) + ', true);')
    print('COMMIT;')


if __name__ == '__main__':
    main()
