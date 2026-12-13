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

Connecticut planning regions are in the 2020 on file only. For 2000 to 2019
they are summed from towns (county subdivision rows, SUMLEV 061):
  2000 to 2009: sub-est00int.csv, the 2000s intercensal file.
  2010 to 2019: SUB-EST2020_ALL.csv, vintage 2020. The Census publishes no
    intercensal subcounty file for the 2010s. Vintage 2020 is the last
    series built on the 2010 census base, so it is the closest match.
Town to region map: bg.ctregions (Census Gazetteer).
"""

from __future__ import annotations

import csv
import io
import re

from bg import ctregions, geography, http

URL_2000S = "https://www2.census.gov/programs-surveys/popest/datasets/2000-2010/intercensal/county/co-est00int-tot.csv"
URL_2010S = ("https://www2.census.gov/programs-surveys/popest/datasets/2010-2020/intercensal/county/"
             "asrh/cc-est2020int-agesex-all.csv")
URL_2020S = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv"

URL_TOWNS_2000S = "https://www2.census.gov/programs-surveys/popest/datasets/2000-2010/intercensal/cities/sub-est00int.csv"
URL_TOWNS_2010S = "https://www2.census.gov/programs-surveys/popest/datasets/2010-2020/cities/SUB-EST2020_ALL.csv"

Series = dict[str, dict[int, int]]
# Region -> year -> old county FIPS -> population, for the Connecticut town sums.
Towns = dict[str, dict[int, dict[str, int]]]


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


def _parse_towns(text: str, mcd_region: dict[str, str], years: range, offset: int = 0) -> Towns:
    out: Towns = {}
    for row in _rows(text):
        if row["SUMLEV"] != "061" or row["STATE"] != "09":
            continue
        region = mcd_region.get(row["COUSUB"])
        if region is None:
            raise ValueError(f"Connecticut town {row['NAME']} ({row['COUSUB']}) is not in the gazetteer")
        county = "09" + row["COUNTY"].zfill(3)
        for year in years:
            by_county = out.setdefault(region, {}).setdefault(year, {})
            by_county[county] = by_county.get(county, 0) + int(row[f"POPESTIMATE{year}"])
    return out


def parse_towns_2000s(text: str, mcd_region: dict[str, str]) -> Towns:
    """Town rows of the 2000s intercensal subcounty file, 2000 to 2009."""
    return _parse_towns(text, mcd_region, range(2000, 2010))


def parse_towns_2010s(text: str, mcd_region: dict[str, str]) -> Towns:
    """Town rows of the vintage 2020 subcounty file, 2010 to 2020.

    2020 is kept only so the household step has weights for 2020 to 2022.
    """
    return _parse_towns(text, mcd_region, range(2010, 2021))


def merge_towns(a: Towns, b: Towns) -> Towns:
    out: Towns = {region: dict(by_year) for region, by_year in a.items()}
    for region, by_year in b.items():
        out.setdefault(region, {}).update(by_year)
    return out


def region_totals(towns: Towns) -> Series:
    """Region -> year -> population, summed over old counties."""
    return {region: {year: sum(by_county.values()) for year, by_county in by_year.items()}
            for region, by_year in towns.items()}


def stitch(s00: Series, s10: Series, s20: Series, ct: Series | None = None) -> Series:
    """One series per place. `ct` adds the Connecticut regions before 2020."""
    out: Series = {}
    for series, lo, hi in ((s00, 2000, 2009), (s10, 2010, 2019), (s20, 2020, 9999)):
        for fips, by_year in series.items():
            for year, pop in by_year.items():
                if lo <= year <= hi:
                    out.setdefault(fips, {})[year] = pop
    for fips, by_year in (ct or {}).items():
        for year, pop in by_year.items():
            if year < 2020:
                out.setdefault(fips, {})[year] = pop
    return out


def read_all() -> Series:
    def get(url: str, key: str) -> str:
        return http.fetch(url, cache_key=key).decode("latin-1")

    return stitch(
        parse_2000s(get(URL_2000S, "pop/co-est00int-tot.csv")),
        parse_2010s(get(URL_2010S, "pop/cc-est2020int-agesex-all.csv")),
        parse_2020s(get(URL_2020S, "pop/co-est2025-alldata.csv")),
        ct=region_totals(read_towns()),
    )


def read_towns() -> Towns:
    """Connecticut town population by region, year and old county, 2000 to 2020."""
    def get(url: str, key: str) -> str:
        return http.fetch(url, cache_key=key).decode("latin-1")

    gaz = ctregions.read_gazetteer()
    return merge_towns(
        parse_towns_2000s(get(URL_TOWNS_2000S, "pop/sub-est00int.csv"), gaz),
        parse_towns_2010s(get(URL_TOWNS_2010S, "pop/SUB-EST2020_ALL.csv"), gaz),
    )
