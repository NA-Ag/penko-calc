"""Compare chart placement after the public-models browser test."""
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from pathlib import Path
import sys

def positions(name):
    records=[]
    with ZipFile(Path('.checks/samples')/(name+'.xlsx')) as book:
        for part in book.namelist():
            if not part.startswith('xl/drawings/drawing') or not part.endswith('.xml'):
                continue
            drawing=ET.fromstring(book.read(part))
            for anchor in drawing.findall('{*}twoCellAnchor'):
                if anchor.find('.//{*}chart') is None:
                    continue
                records.append(tuple(int(anchor.findtext('{*}'+end+'/{*}'+field)) for end in ('from','to') for field in ('col','colOff','row','rowOff')))
    return sorted(records)

expected=positions('kpi')
assert len(expected)==6
for browser in ('firefox','chromium'):
    actual=positions('kpi-'+browser+('-web' if '--web' in sys.argv else ''))
    assert expected==actual,(expected,actual)
    print(browser, len(actual), 'chart anchors retained')
