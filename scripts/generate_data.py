#!/usr/bin/env python3
"""Export every non-empty cell of the Google Sheet into src data for the site.

The script uses the public gviz endpoint, so it works without OAuth. Run:
    python3 scripts/generate_data.py
"""
import html
import json
import math
import re
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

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

REPORT_DATE = "14.11.2026"
JUNK_CHANNEL_NOTE = "все про разнорабочих на один день"
STALE_CHANNEL_NOTE = "канал заглох ещё в июне, упс"
MESSAGE_FALLBACKS = {
    "https://t.me/rabotudamufa": "300",
    "https://t.me/podrabotka_vl": "250",
}
SUMMARY_SKIP = {"Лабораторная работа №5"}
SUMMARY_FIXES = (
    ("прибыльне", "прибыльные"),
    ("Даннных", "Данных"),
    ("В2В-SaaS", "B2B-SaaS"),
    ("27-343", "27 343"),
    ("27 343 сообщений", "27 343 сообщения"),
    ("12-774", "12 774"),
    ("14-569", "14 569"),
    ("6332 вакансий", "6 332 вакансии"),
    ("Из них - 336", "Из них 336"),
    ("Топ-10 рынков", "Топ-3 рынка"),
    ("Сфера ЧОП заняла восьмое место наравне с офисным персоналом (4.40% и 4.80%)",
     "Сфера ЧОП заняла восьмое место, офисный персонал — седьмое (4,40% и 4,80%)"),
    ("косвенно как а не как", "косвенно, а не как"),
)
TOP15_BASE_FIXES = {
    "// резко больше, потому что в одном сообщений могло быть несколько вакансий на одно предприятие":
        "Резко больше: в одном сообщении могло быть несколько вакансий на одно предприятие.",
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
    items = [str(row_cells(r)[0]) for r in t["rows"] if row_cells(r) and row_cells(r)[0] not in (None, "")]
    items = [item for item in items if item.strip() not in SUMMARY_SKIP]
    for i, item in enumerate(items):
        for old, new in SUMMARY_FIXES:
            item = item.replace(old, new)
        items[i] = item
    if items:
        items[0] = REPORT_DATE
    return items


def build_professions():
    t = table(SHEETS["professions"])
    rows = t["rows"]
    data = []
    for row in rows[2:]:
        cells = row_cells(row)[:7]
        if len(cells) < 7 or cells[1] in (None, ""):
            continue
        data.append([int(cells[0]), cells[1]] + [int(v or 0) for v in cells[2:7]])
    return {
        "date": REPORT_DATE,
        "headers": ["№", "Профессия", "БД-1 подработка", "БД-2 шабашка", "БД-3 халтура", "БД-4 вахта", "Итого"],
        "rows": data,
        "extra": {"cell": "H1", "value": REPORT_DATE},
    }


def build_channels():
    t = table(SHEETS["channels"])
    rows = t["rows"]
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
            cells = row_cells(rows[i])[1:5]
            if not cells[0]:
                continue
            if with_messages:
                if "мусор" in str(cells[3] or "").lower():
                    continue
                match = re.match(r"\s*(\d+)", str(cells[3] or ""))
                cells[3] = (match.group(1) if match else
                            MESSAGE_FALLBACKS.get(str(cells[1] or "").strip(), "—"))
            elif str(cells[3] or "").strip() in (JUNK_CHANNEL_NOTE, STALE_CHANNEL_NOTE):
                cells[3] = ""
            data.append(cells)
        result.append({
            "title": title,
            "headers": ["Название", "Ссылка", "Аудитория", "Сообщений"] if with_messages
                       else ["Название", "Ссылка", "Аудитория", "Примечание"],
            "rows": data,
        })
    return {
        "date": REPORT_DATE,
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
            note = str(cells[3] or "").strip()
            if note in TOP15_BASE_FIXES:
                cells[3] = TOP15_BASE_FIXES[note]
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
    description = head[0].replace("№1.2.2 Топ-15", "№1.2.2. Топ-15")
    description = description.replace("баз данных Показывает", "баз данных. Показывает")
    return {
        "description": description,
        "totalsHeaders": ["База", "Всего", "Дубли", "Итог", "Профессий", "Из них повторяются"],
        "totals": totals,
        "baseHeaders": ["База", "Сообщений в базе", "Вакансий", "Комментарий"],
        "baseRows": base_rows,
        "top": top,
    }


CITIES = [
    ("Москва", 55.7558, 37.6173, [r"москв", r"moscow"]),
    ("Санкт-Петербург", 59.9343, 30.3351, [r"санкт-петербург", r"петербург", r"питер", r"spb", r"peterburg"]),
    ("Владивосток", 43.1155, 131.8855, [r"владивосток", r"podrabotka_vl", r"vladivostok"]),
    ("Уфа", 54.7388, 55.9721, [r"уф[аи]", r"ufa", r"bashkiri"]),
    ("Новосибирск", 55.0084, 82.9357, [r"новосибирск", r"novosibirsk", r"nsk"]),
    ("Омск", 54.9885, 73.3242, [r"омск", r"omsk"]),
    ("Саратов", 51.5336, 46.0343, [r"саратов", r"saratov"]),
    ("Казань", 55.7963, 49.1064, [r"казан", r"kazan", r"kzn"]),
    ("Нижний Новгород", 56.3269, 44.0059, [r"нижний новгород", r"novgorod_nizhniy"]),
    ("Нефтекамск", 56.0956, 54.2775, [r"нефтекамск", r"neftekamsk"]),
    ("Красноярск", 56.0153, 92.8932, [r"красноярск", r"haltura26"]),
    ("Самара", 53.1959, 50.1002, [r"самар", r"samar"]),
    ("Оренбург", 51.7727, 55.0988, [r"оренбург", r"orenbyrg"]),
    ("Якутск", 62.0355, 129.6755, [r"якутск", r"yakutsk"]),
]


def parse_int(value):
    digits = re.sub(r"[\s\u00a0.\-]", "", str(value or ""))
    return int(digits) if digits.isdigit() else 0


def build_geo(channels):
    """Derivative view: cities explicitly named in channel titles / links."""
    counts = {name: {"name": name, "lat": lat, "lon": lon, "channels": 0, "audience": 0,
                     "titles": [], "items": []}
              for name, lat, lon, _ in CITIES}
    unmatched = 0
    for group in channels["groups"]:
        for row in group["rows"]:
            title = str(row[0] or "")
            link = str(row[1] or "")
            haystack = (title + " " + link).lower()
            match = None
            for name, _lat, _lon, patterns in CITIES:
                if any(re.search(pattern, haystack) for pattern in patterns):
                    match = name
                    break
            if not match:
                unmatched += 1
                continue
            audience = parse_int(row[2])
            counts[match]["channels"] += 1
            counts[match]["audience"] += audience
            counts[match]["titles"].append(title.strip())
            counts[match]["items"].append({"title": title.strip(), "audience": audience, "group": group["title"]})
    cities = [counts[name] for name, *_ in CITIES if counts[name]["channels"]]
    return {"cities": cities, "unmatched": unmatched, "matched": sum(c["channels"] for c in cities)}


GEO_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/"
    "geojson/ne_50m_admin_0_countries.geojson"
)


def country_polygons(name):
    raw = urllib.request.urlopen(GEO_URL, timeout=90).read().decode("utf-8")
    collection = json.loads(raw)
    for feature in collection["features"]:
        props = feature.get("properties", {})
        if props.get("ADMIN") != name and props.get("NAME") != name:
            continue
        geometry = feature["geometry"]
        if geometry["type"] == "Polygon":
            return [geometry["coordinates"]]
        if geometry["type"] == "MultiPolygon":
            return geometry["coordinates"]
    raise RuntimeError(f"Geometry for {name} not found in Natural Earth")


def point_in_polygon(points, ring):
    """Vectorised ray casting for an Nx2 array and a closed ring."""
    x = points[:, 0]
    y = points[:, 1]
    inside = np.zeros(len(points), dtype=bool)
    previous = len(ring) - 1
    for current in range(len(ring)):
        xi, yi = ring[current]
        xj, yj = ring[previous]
        if yi != yj:
            crossing = ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi) + xi)
            inside ^= crossing
        previous = current
    return inside


def color_index(lon, lat):
    west_to_east = (float(lon) - 19.0) / 161.0
    south_to_north = (float(lat) - 41.0) / 37.0
    value = west_to_east * 0.72 + south_to_north * 0.28
    return max(0, min(4, int(value * 5)))


def build_dotmap():
    """Dense dot matrix covering Russia and Belarus, plus dotted borders."""
    polygons = country_polygons("Russia") + country_polygons("Belarus")

    lons = np.arange(19.0, 180.01, 0.42)
    lats = np.arange(41.0, 78.01, 0.23)
    grid_x, grid_y = np.meshgrid(lons, lats)
    candidates = np.column_stack([grid_x.ravel(), grid_y.ravel()])
    inside_any = np.zeros(len(candidates), dtype=bool)

    for polygon in polygons:
        exterior = np.array(polygon[0], dtype=float)
        min_lon, min_lat = exterior.min(axis=0)
        max_lon, max_lat = exterior.max(axis=0)
        bbox = ((candidates[:, 0] >= min_lon) & (candidates[:, 0] <= max_lon) &
                (candidates[:, 1] >= min_lat) & (candidates[:, 1] <= max_lat))
        if not bbox.any():
            continue
        subset = candidates[bbox]
        mask = point_in_polygon(subset, exterior)
        for hole in polygon[1:]:
            mask &= ~point_in_polygon(subset, np.array(hole, dtype=float))
        inside_any[bbox] |= mask

    fill = [[round(float(lon), 3), round(float(lat), 3), color_index(lon, lat)]
            for lon, lat in candidates[inside_any]]

    border = []
    spacing = 0.17
    for polygon in polygons:
        for ring in polygon:
            for start, end in zip(ring[:-1], ring[1:]):
                dx = float(end[0]) - float(start[0])
                dy = float(end[1]) - float(start[1])
                length = math.hypot(dx, dy)
                steps = max(1, int(length / spacing))
                for step in range(steps):
                    ratio = step / steps
                    lon = float(start[0]) + dx * ratio
                    lat = float(start[1]) + dy * ratio
                    border.append([round(lon, 3), round(lat, 3), color_index(lon, lat)])

    return {
        "fill": fill,
        "border": border,
        "majorCities": [
            {"name": "Минск", "lat": 53.9006, "lon": 27.5590, "reference": True},
            {"name": "Санкт-Петербург", "lat": 59.9343, "lon": 30.3351, "reference": False},
            {"name": "Москва", "lat": 55.7558, "lon": 37.6173, "reference": False},
            {"name": "Саратов", "lat": 51.5336, "lon": 46.0343, "reference": False},
            {"name": "Хабаровск", "lat": 48.4827, "lon": 135.0838, "reference": True},
        ],
    }


def build_markets():
    t = table(SHEETS["markets"])
    head = labels(SHEETS["markets"])
    data = []
    for row in t["rows"]:
        cells = row_cells(row)[:8]
        if cells[1]:
            data.append([int(cells[0]), cells[1], cells[2]] + [int(v or 0) for v in cells[3:8]])
    description = (head[1] or "").replace("OpenCode+BigPickle", "Claude Fable 5.2")
    description = description.replace("№1.3.1 - ", "№1.3.1 — ")
    description = re.sub(r"\s*Рынок\s*$", "", description).strip()
    parts = re.split(r"\s*Метод работы:\s*", description, maxsplit=1)
    description = parts[0].strip()
    method = f"Метод работы: {parts[1].strip()}" if len(parts) > 1 else ""
    if description and not description.endswith((".", "!", "?")):
        description += "."
    if method and not method.endswith("."):
        method += "."
    return {
        "description": description,
        "method": method,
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
    data["geo"] = build_geo(data["channels"])
    data["dotmap"] = build_dotmap()
    OUT.write_text(
        "/* Generated from Google Sheets by scripts/generate_data.py — do not edit by hand. */\n"
        "window.SHEET_DATA = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUT.relative_to(ROOT)}")
    print(f"summary={len(data['summary'])} professions={len(data['professions']['rows'])} "
          f"channels={sum(len(g['rows']) for g in data['channels']['groups'])} "
          f"markets={len(data['markets']['rows'])} "
          f"dots={len(data['dotmap']['fill'])}+{len(data['dotmap']['border'])}")


if __name__ == "__main__":
    main()
