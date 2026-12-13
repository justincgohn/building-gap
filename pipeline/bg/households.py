"""Average household size and household counts by county, 2000 to the latest year.

Source: the Census Data API, https://api.census.gov/data/
  2000  dec/sf1   P017001 average household size, P015001 households
  2010  dec/sf1   H012001 average household size, P018001 households
  2020  dec/dhc   H8_001N population in households, H9_001N households
        (the 2020 file has no average-size variable; size is H8_001N / H9_001N)
  2009 on, each year  acs/acs5  B25010_001E average household size,
        B11001_001E households. The year in the path is the last year of the
        five-year span. A Census year replaces the ACS value in 2010 and 2020.
Variable names were checked in each dataset's variables.json.

Between published points the values run in a straight line. After the last
point the latest values carry forward. Before the first point (a place that
begins late, such as a Connecticut planning region) the first values carry back.

The API now sends a request without a key to a "Missing Key" page. Set
CENSUS_API_KEY in the environment (a free key, never stored in the repo) and
it is added to the request. The key is not part of the cache key.
"""

from __future__ import annotations

import json
import os
from typing import Iterable

from bg import config, geography, http

API = "https://api.census.gov/data"

Points = dict[str, dict[int, tuple[float, int]]]

NO_VALUE_BELOW = 0  # ACS marks missing values with large negative numbers


class CensusKeyError(RuntimeError):
    """The API did not return JSON, usually because a key is needed."""


def get_json(path: str, variables: str, cache_key: str) -> list[list]:
    """One county table from the API, as the API's list of rows (header first)."""
    url = f"{API}/{path}?get=NAME,{variables}&for=county:*"
    key = os.environ.get("CENSUS_API_KEY")
    if key:
        url += f"&key={key}"
    body = http.fetch(url, cache_key=cache_key)
    try:
        return json.loads(body)
    except ValueError:
        # Do not keep an error page in the cache.
        (config.CACHE_DIR / "raw" / cache_key).unlink(missing_ok=True)
        raise CensusKeyError(
            f"{path}: the Census API did not return JSON. It needs a key; set CENSUS_API_KEY."
        ) from None


def _num(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number > NO_VALUE_BELOW else None


def parse_api(
    rows: str | list[list],
    *,
    year: int,
    count: str,
    size: str | None = None,
    pop: str | None = None,
) -> dict[str, tuple[float, int]]:
    """Rows from one API table to 2023 FIPS -> (average size, households).

    Give `size` for a table with an average, or `pop` (population in
    households) to compute it. Old places that merge are combined with
    households as weights.
    """
    table = json.loads(rows) if isinstance(rows, str) else rows
    header = table[0]
    index = {name: i for i, name in enumerate(header)}
    totals: dict[str, list[float]] = {}  # fips -> [household population, households]
    for row in table[1:]:
        households = _num(row[index[count]])
        people = _num(row[index[pop]]) if pop else None
        average = _num(row[index[size]]) if size else None
        if households is None:
            continue
        if people is None:
            if average is None:
                continue
            people = average * households
        fips = geography.to_2023(row[index["state"]] + row[index["county"]], year)
        if fips is None:
            continue
        acc = totals.setdefault(fips, [0.0, 0.0])
        acc[0] += people
        acc[1] += households
    return {f: (_round(p / h), int(h)) for f, (p, h) in totals.items() if h > 0}


def _round(x: float) -> float:
    return round(x, 6)


def combine_points(acs: Points, census: Points) -> Points:
    """ACS points overlaid with census points; the census year wins."""
    out: Points = {f: dict(by_year) for f, by_year in acs.items()}
    for fips, by_year in census.items():
        out.setdefault(fips, {}).update(by_year)
    return out


def fill(points: Points, years: Iterable[int]) -> Points:
    """Straight line between points, latest carried forward, first carried back."""
    years = list(years)
    out: Points = {}
    for fips, by_year in points.items():
        known = sorted(by_year)
        if not known:
            continue
        filled: dict[int, tuple[float, int]] = {}
        for year in years:
            if year in by_year:
                filled[year] = by_year[year]
            elif year < known[0]:
                filled[year] = by_year[known[0]]
            elif year > known[-1]:
                filled[year] = by_year[known[-1]]
            else:
                lo = max(y for y in known if y < year)
                hi = min(y for y in known if y > year)
                t = (year - lo) / (hi - lo)
                (s0, h0), (s1, h1) = by_year[lo], by_year[hi]
                filled[year] = (_round(s0 + (s1 - s0) * t), round(h0 + (h1 - h0) * t))
        out[fips] = filled
    return out


def read_all(years: Iterable[int], acs_last: int = 2024) -> Points:
    """FIPS -> year -> (average size, households), for every year asked."""
    years = list(years)
    acs: Points = {}
    for ay in range(2009, acs_last + 1):
        table = get_json(f"{ay}/acs/acs5", "B25010_001E,B11001_001E", f"census/acs5_{ay}_county.json")
        for fips, point in parse_api(table, year=ay, size="B25010_001E", count="B11001_001E").items():
            acs.setdefault(fips, {})[ay] = point
    census: Points = {}
    sources = (
        (2000, "2000/dec/sf1", "P017001,P015001", dict(size="P017001", count="P015001")),
        (2010, "2010/dec/sf1", "H012001,P018001", dict(size="H012001", count="P018001")),
        (2020, "2020/dec/dhc", "H8_001N,H9_001N", dict(pop="H8_001N", count="H9_001N")),
    )
    for cy, path, variables, kw in sources:
        table = get_json(path, variables, f"census/dec_{cy}_county.json")
        for fips, point in parse_api(table, year=cy, **kw).items():
            census.setdefault(fips, {})[cy] = point
    return fill(combine_points(acs, census), years)
