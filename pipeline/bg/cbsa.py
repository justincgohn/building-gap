"""2023 metropolitan statistical areas, from the Census copy of OMB's July 2023 delineation.

https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx
One sheet, "List 1". Two title rows, then the header on row 3. One row per
county (or Connecticut planning region) per CBSA, with metropolitan division
codes repeated across rows. Only the "Metropolitan Statistical Area" type is
kept. Puerto Rico is left out, because the permit series does not cover it.
"""

from __future__ import annotations

import io
import re

import openpyxl

from bg import http

URL = ("https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/"
       "delineation-files/list1_2023.xlsx")
METRO = "Metropolitan Statistical Area"


def _short(title: str) -> list[str]:
    """City names in a CBSA title: "Austin-Round Rock-San Marcos, TX" gives three."""
    cities = re.sub(r",\s*[A-Z]{2}(-[A-Z]{2})*$", "", title)
    return [part.strip() for part in cities.split("-") if part.strip()]


def parse(xlsx: bytes) -> dict[str, dict]:
    ws = openpyxl.load_workbook(io.BytesIO(xlsx), read_only=True).active
    out: dict[str, dict] = {}
    for row in ws.iter_rows(min_row=4, values_only=True):
        code, title, kind, state, county = row[0], row[3], row[4], row[9], row[10]
        if kind != METRO or not code or state == "72":
            continue
        place = out.setdefault(str(code), {"name": title, "counties": [], "short": _short(title)})
        place["counties"].append(f"{state}{county}")
    for place in out.values():
        place["counties"].sort()
    return out


def read_2023() -> dict[str, dict]:
    return parse(http.fetch(URL, cache_key="cbsa/list1_2023.xlsx"))
