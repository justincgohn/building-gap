"""Building Permits Survey, county annual files.

One file per year: https://www2.census.gov/econ/bps/County/co<YYYY>a.txt
Comma separated, three header lines. Columns 0 to 5 are survey date, state
FIPS, county FIPS, region, division and county name. Then four groups of
three (bldgs, units, value): 1-unit, 2-units, 3-4 units, 5+ units, all
imputed to cover non-reporters. Four more groups follow with reported-only
figures ("rep"). This reader uses units from the imputed groups.

Connecticut's planning regions are in this file from 2023. For earlier years
they come from the place files (bg.ctregions).
"""

from __future__ import annotations

from bg import ctregions, geography, http

URL = "https://www2.census.gov/econ/bps/County/co{year}a.txt"

# Index of the "units" column in each imputed group.
_UNIT_COLS = {"sf": 7, "u2": 10, "u34": 13, "u5": 16}


def parse(text: str, year: int) -> dict[str, dict[str, int]]:
    """Parse one file's text into 2023 FIPS -> {sf, u2, u34, u5} units."""
    out: dict[str, dict[str, int]] = {}
    for line in text.splitlines():
        cols = line.split(",")
        if len(cols) < 18 or not (cols[0].strip().isdigit() and len(cols[0].strip()) == 4):
            continue  # header lines, blank lines
        fips = geography.to_2023(cols[1].strip() + cols[2].strip(), year)
        if fips is None:
            continue
        units = {key: int(cols[i]) for key, i in _UNIT_COLS.items()}
        if fips in out:  # a merged county: add the old place to the new one
            for key in units:
                out[fips][key] += units[key]
        else:
            out[fips] = units
    return out


def read_year(year: int) -> dict[str, dict[str, int]]:
    body = http.fetch(URL.format(year=year), cache_key=f"bps/co{year}a.txt")
    out = parse(body.decode("latin-1"), year)
    if year < geography.CT_REGION_FROM:
        # The county file has Connecticut's old counties, which parse() drops.
        # The planning regions are summed from the town rows in the place file.
        out.update(ctregions.read_permits(year))
    return out
