#!/usr/bin/env python3
"""Check that data.js matches the cleaned output of generate_data.py.

The source sheets are fetched through the public gviz endpoint, so no local
temporary files or machine-specific paths are required.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

import generate_data as generate


def load_data():
    raw = (ROOT / "data.js").read_text(encoding="utf-8")
    return json.loads(raw[raw.index("{"):raw.rindex("}") + 1])


def main():
    data = load_data()
    channels = generate.build_channels()
    expected = {
        "summary": generate.build_summary(),
        "professions": generate.build_professions(),
        "channels": channels,
        "top15": generate.build_top15(),
        "markets": generate.build_markets(),
        "geo": generate.build_geo(channels),
    }

    checks = [(f"{name} matches generator", data.get(name) == value)
              for name, value in expected.items()]
    checks.append(("report dates", {
        data["summary"][0],
        data["professions"]["date"],
        data["channels"]["date"],
        data["professions"]["extra"]["value"],
    } == {generate.REPORT_DATE}))
    checks.append(("channel count", sum(len(g["rows"]) for g in channels["groups"]) == 40))
    checks.append(("message counts filled",
                   all(row[3] for row in channels["groups"][0]["rows"])))
    checks.append(("geo totals", data["geo"]["matched"] + data["geo"]["unmatched"] == 40))
    checks.append(("donut totals",
                   sum(int(r[1]) for r in data["top15"]["totals"]) == 27343 and
                   sum(int(r[3]) for r in data["top15"]["totals"]) == 14569))
    checks.append(("meta source", data["meta"]["source"] ==
                   f"https://docs.google.com/spreadsheets/d/{generate.SHEET_ID}/edit?usp=drivesdk"))

    for name, ok in checks:
        print(("OK   " if ok else "FAIL ") + name)
    if not all(ok for _, ok in checks):
        return 1
    print("data.js matches the cleaned Google Sheets export.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
