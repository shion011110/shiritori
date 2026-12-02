"""Strict JMdict importer for the Shiritori game.

A reading is excluded globally if JMdict assigns that reading to ANY
non-common-noun sense (verbs, adjectives, adverbs, proper nouns, etc.).
This intentionally prefers false negatives over allowing non-noun readings.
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


def reading_key(value):
    # JMdict may use a dot to mark an okurigana boundary; it is not
    # a phonetic distinction for the game, so compare the plain kana.
    return re.sub(r'[.・･]', '', kana(value))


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


def applicable_readings(sense, readings):
    restricted = [x.text for x in sense.findall('stagr') if x.text]
    for reading in readings:
        original = reading.findtext('reb', '')
        if not original:
            continue
        if restricted and original not in restricted:
            continue
        yield original


def rows(path):
    # Pass 1: ban a reading globally if it has any non-common-noun usage.
    banned = set()
    for entry in entries(path):
        readings = entry.findall('r_ele')
        senses = entry.findall('sense')
        for sense, pos in zip(senses, sense_pos(senses)):
            if not pos or any(tag != COMMON_NOUN for tag in pos):
                banned.update(reading_key(value) for value in applicable_readings(sense, readings))

    # Pass 2: retain only common-noun readings not banned anywhere.
    seen = set()
    for entry in entries(path):
        readings = entry.findall('r_ele')
        heads = [x.text for x in entry.findall('k_ele/keb') if x.text]
        senses = entry.findall('sense')
        for sense, pos in zip(senses, sense_pos(senses)):
            if pos != [COMMON_NOUN]:
                continue
            restricted_heads = [x.text for x in sense.findall('stagk') if x.text]
            for reading in readings:
                original = reading.findtext('reb', '')
                normalized = kana(original)
                if not KANA_RE.fullmatch(normalized) or reading_key(original) in banned:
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
