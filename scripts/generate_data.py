#!/usr/bin/env python3
"""Export every non-empty cell of the Google Sheet into src data for the site.

The script uses the public gviz endpoint, so it works without OAuth. Run:
    python3 scripts/generate_data.py
"""
import html
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

SHEET_ID = "1ccNMR0qu5clE3uQlDHpo3JXs-QaUvvEct1PT4WSHQ5s"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data.js"

SHEETS = {
    "summary": "Вся работа тезисно",
    "professions": "1.1",
    "channels": "1.1.1",
    "top15": "1.1.2",
    "markets": "1.2",
}


def fetch(name, fmt="json"):
    url = (
        f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq"
        f"?tqx=out:{fmt}&sheet={urllib.parse.quote(name)}"
    )
    return urllib.request.urlopen(url, timeout=60).read().decode("utf-8")


def table(name):
    raw = fetch(name, "json")
    payload = json.loads(re.search(r"setResponse\((.*)\);", raw, re.S).group(1))
    if payload.get("status") != "ok":
        raise RuntimeError(f"{name}: {payload.get('errors')}")
    return payload["table"]


def labels(name):
    """Column labels from the HTML representation (they are not in the JSON payload)."""
    raw = fetch(name, "html")
    first_row = re.search(r"<tr[^>]*>(.*?)</tr>", raw, re.S).group(1)
    cells = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", first_row, re.S)
    return [html.unescape(re.sub(r"<[^>]+>", "", cell)).strip() for cell in cells]


def cell_text(cell):
    if not cell:
        return ""
    return cell.get("f") if cell.get("f") is not None else cell.get("v")


def row_cells(row):
    cells = row.get("c", [])
    return [cell_text(c) for c in cells]


def col_letter(index):
    result = ""
    while True:
        result = chr(65 + index % 26) + result
        index = index // 26 - 1
        if index < 0:
            return result


def build_summary():
    t = table(SHEETS["summary"])
    return [str(row_cells(r)[0]) for r in t["rows"] if row_cells(r) and row_cells(r)[0] not in (None, "")]


def build_professions():
    t = table(SHEETS["professions"])
    rows = t["rows"]
    date = cell_text(rows[0]["c"][7])
    data = []
    for row in rows[2:]:
        cells = row_cells(row)[:7]
        if len(cells) < 7 or cells[1] in (None, ""):
            continue
        data.append([int(cells[0]), cells[1]] + [int(v or 0) for v in cells[2:7]])
    return {
        "date": date,
        "headers": ["№", "Профессия", "БД-1 подработка", "БД-2 шабашка", "БД-3 халтура", "БД-4 вахта", "Итого"],
        "rows": data,
        "extra": {"cell": "H1", "value": date},
    }


def build_channels():
    t = table(SHEETS["channels"])
    rows = t["rows"]
    date = cell_text(rows[0]["c"][4])
    notes = [cell_text(rows[i]["c"][5]) for i in range(1, 5)]
    groups = [
        ("Подработка", 3, 14, True),
        ("Шабашка", 15, 25, False),
        ("Халтура", 26, 36, False),
        ("Вахта", 37, 47, False),
    ]
    result = []
    for title, start, end, with_messages in groups:
        data = []
        for i in range(start, end):
            cells = row_cells(rows[i])[:5]
            if not cells[1]:
                continue
            data.append(cells if with_messages else cells[:4])
        result.append({
            "title": title,
            "headers": ["Название", "Ссылка", "Аудитория", "Сообщений"] if with_messages
                       else ["Название", "Ссылка", "Аудитория"],
            "rows": data,
        })
    return {
        "date": date,
        "notesTitle": notes[0],
        "notes": [n for n in notes[1:] if n],
        "groups": result,
    }


def build_top15():
    t = table(SHEETS["top15"])
    rows = t["rows"]
    head = labels(SHEETS["top15"])
    totals = [row_cells(rows[i])[1:7] for i in range(4)]
    bases = [r[0] for r in totals]
    base_rows = []
    for i in range(5, 10):
        cells = row_cells(rows[i])[1:5]
        if cells[0]:
            base_rows.append(cells)
    top = []
    for group_index, (first, second) in enumerate([(0, 1), (3, 4), (6, 7), (9, 10)]):
        data = []
        for i in range(10, 25):
            cells = row_cells(rows[i])
            pair = [cells[first], cells[second]]
            if pair[0] not in (None, "") and pair[1]:
                data.append([int(pair[0]), pair[1]])
        top.append({"base": bases[group_index], "rows": data})
    return {
        "description": head[0],
        "totalsHeaders": head[1:7],
        "totals": totals,
        "baseHeaders": ["База", "Сообщений в базе", "D", "E"],
        "baseRows": base_rows,
        "top": top,
    }


def build_markets():
    t = table(SHEETS["markets"])
    head = labels(SHEETS["markets"])
    data = []
    for row in t["rows"]:
        cells = row_cells(row)[:8]
        if cells[1]:
            data.append([int(cells[0]), cells[1], cells[2]] + [int(v or 0) for v in cells[3:8]])
    return {
        "description": head[1],
        "headers": [head[0], "Рынок"] + head[2:8],
        "rows": data,
    }


def main():
    data = {
        "meta": {
            "title": "Большая (очень) работа по аналитике рынка",
            "source": f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit?usp=drivesdk",
            "sheets": list(SHEETS.values()),
        },
        "summary": build_summary(),
        "professions": build_professions(),
        "channels": build_channels(),
        "top15": build_top15(),
        "markets": build_markets(),
    }
    OUT.write_text(
        "/* Generated from Google Sheets by scripts/generate_data.py — do not edit by hand. */\n"
        "window.SHEET_DATA = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUT.relative_to(ROOT)}")
    print(f"summary={len(data['summary'])} professions={len(data['professions']['rows'])} "
          f"channels={sum(len(g['rows']) for g in data['channels']['groups'])} "
          f"markets={len(data['markets']['rows'])}")


if __name__ == "__main__":
    main()
