"""County population on July 1, 2000 to the latest year, three Census series stitched.

2000 to 2009: co-est00int-tot.csv, the 2000s intercensal file (tied to the
  2000 and 2010 censuses). Wide: POPESTIMATE2000 ... POPESTIMATE2010.
2010 to 2019: cc-est2020int-agesex-all.csv, the 2010 to 2020 intercensal file
  (tied to the 2010 and 2020 censuses). Long: one row per county and YEAR code.
  YEAR 1 is the April 1, 2010 base, 2 to 11 are July 1, 2010 to 2019, and 12
  is April 1, 2020. Only 2 to 11 are used. The Census publishes no
  county totals file for the 2010s intercensal series. This age-and-sex file
  carries the total in POPESTIMATE.
2020 on: co-est2025-alldata.csv, the latest vintage, based on the 2020 census.

Each year comes from exactly one series. 2010 comes from the 2010s file, not
the 2000s file's POPESTIMATE2010.
"""

from __future__ import annotations

import csv
import io
import re

from bg import geography, http

URL_2000S = "https://www2.census.gov/programs-surveys/popest/datasets/2000-2010/intercensal/county/co-est00int-tot.csv"
URL_2010S = ("https://www2.census.gov/programs-surveys/popest/datasets/2010-2020/intercensal/county/"
             "asrh/cc-est2020int-agesex-all.csv")
URL_2020S = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv"

Series = dict[str, dict[int, int]]


def _rows(text: str):
    return csv.DictReader(io.StringIO(text.lstrip("﻿")))


def _fips(row: dict) -> str | None:
    if int(row["SUMLEV"]) != 50:
        return None
    return row["STATE"].zfill(2) + row["COUNTY"].zfill(3)


def _add(out: Series, fips: str, year: int, pop: int) -> None:
    """Add to a 2023 place. Several source rows can land on one place."""
    new = geography.to_2023(fips, year)
    if new is not None:
        out.setdefault(new, {})
        out[new][year] = out[new].get(year, 0) + pop


def parse_2000s(text: str) -> Series:
    out: Series = {}
    for row in _rows(text):
        fips = _fips(row)
        if fips is None:
            continue
        for year in range(2000, 2010):
            _add(out, fips, year, int(row[f"POPESTIMATE{year}"]))
    return out


def parse_2010s(text: str) -> Series:
    out: Series = {}
    for row in _rows(text):
        fips = _fips(row)
        code = int(row["YEAR"])
        if fips is None or not 2 <= code <= 11:
            continue
        _add(out, fips, 2008 + code, int(row["POPESTIMATE"]))
    return out


def parse_2020s(text: str) -> Series:
    out: Series = {}
    for row in _rows(text):
        fips = _fips(row)
        if fips is None:
            continue
        for col in row:
            m = re.fullmatch(r"POPESTIMATE(\d{4})", col)
            if m and int(m.group(1)) >= 2020:
                _add(out, fips, int(m.group(1)), int(row[col]))
    return out


def stitch(s00: Series, s10: Series, s20: Series) -> Series:
    out: Series = {}
    for series, lo, hi in ((s00, 2000, 2009), (s10, 2010, 2019), (s20, 2020, 9999)):
        for fips, by_year in series.items():
            for year, pop in by_year.items():
                if lo <= year <= hi:
                    out.setdefault(fips, {})[year] = pop
    return out


def read_all() -> Series:
    def get(url: str, key: str) -> str:
        return http.fetch(url, cache_key=key).decode("latin-1")

    return stitch(
        parse_2000s(get(URL_2000S, "pop/co-est00int-tot.csv")),
        parse_2010s(get(URL_2010S, "pop/cc-est2020int-agesex-all.csv")),
        parse_2020s(get(URL_2020S, "pop/co-est2025-alldata.csv")),
    )
