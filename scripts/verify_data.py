#!/usr/bin/env python3
"""Check that every non-empty source cell is present in data.js."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = Path('/private/var/folders/lj/ntcszb7d2kvdm346zycdz4p80000gn/T/opencode/data')

raw = (ROOT / 'data.js').read_text(encoding='utf-8')
data = json.loads(raw[raw.index('=') + 1:].strip().rstrip(';'))


def sheet(index):
    return json.loads((TMP / f'sheet{index}.json').read_text(encoding='utf-8'))['table']['rows']


def cells(row):
    return [(c or {}).get('f', (c or {}).get('v')) for c in row.get('c', [])]


checks = []

summary = [cells(r)[0] for r in sheet(0) if cells(r) and cells(r)[0] not in (None, '')]
checks.append(('summary', summary == data['summary']))

prof_rows = []
for row in sheet(1)[2:]:
    c = cells(row)[:7]
    if len(c) == 7 and c[1]:
        prof_rows.append([int(c[0]), c[1]] + [int(v or 0) for v in c[2:7]])
checks.append(('professions', prof_rows == data['professions']['rows']))

chan = sheet(2)
chan_expected = []
for start, end in [(3, 14), (15, 25), (26, 36), (37, 47)]:
    for i in range(start, end):
        c = cells(chan[i])[:5]
        if c[1]:
            chan_expected.append([x for x in c[:4] if x not in (None, '')])
chan_actual = []
for group in data['channels']['groups']:
    for row in group['rows']:
        chan_actual.append([x for x in row[:4] if x not in (None, '')])
checks.append(('channels', chan_expected == chan_actual))
checks.append(('channel notes', [cells(chan[i])[5] for i in range(1, 5)] ==
               [data['channels']['notesTitle']] + data['channels']['notes']))

top = sheet(3)
checks.append(('top15 totals', [cells(top[i])[1:7] for i in range(4)] == data['top15']['totals']))
checks.append(('top15 base rows',
               [[v if v is not None else '' for v in cells(top[i])[1:5]] for i in range(5, 10)]
               == data['top15']['baseRows']))
top_expected = []
for first, second in [(0, 1), (3, 4), (6, 7), (9, 10)]:
    rows = []
    for i in range(10, 25):
        c = cells(top[i])
        if c[first] not in (None, '') and c[second]:
            rows.append([int(c[first]), c[second]])
    top_expected.append(rows)
checks.append(('top15 mini tables', top_expected == [t['rows'] for t in data['top15']['top']]))

market_expected = []
for row in sheet(4):
    c = cells(row)[:8]
    if c[1]:
        market_expected.append([int(c[0]), c[1], c[2]] + [int(v or 0) for v in c[3:8]])
checks.append(('markets', market_expected == data['markets']['rows']))

for name, ok in checks:
    print(('OK   ' if ok else 'FAIL ') + name)
if not all(ok for _, ok in checks):
    raise SystemExit(1)
print('All source cells accounted for.')
