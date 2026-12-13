"""Connecticut planning regions rebuilt from towns, for the years before 2023.

Connecticut replaced its eight counties with nine planning regions. The permit
county files use regions from 2023 and the population county file from 2020.
Before that, the regions are made of whole towns, so they are summed from towns.

Town to region: the 2022 Census Gazetteer county subdivision file for
Connecticut. Its GEOID is state (2) + region (3) + town code (5), so the
planning region sits where a county code would.

Permits: the Building Permits Survey place files for the Northeast region,
https://www2.census.gov/econ/bps/Place/Northeast%20Region/ne<YYYY>a.txt
  2007 on: has a "FIPS MCD" column, the Census town code. Used directly.
  2000 to 2006: no town code. The 6-digit place ID in column 2 is the same
  in every year, so the town code is read from the 2007 file by that ID.
A borough or city inside a town has its own row and the same town code, so a
town's permits are the sum of its rows. Units are the first four groups
(1-unit, 2-units, 3-4 units, 5+ units), which include the Census's
imputation for months not reported. The "rep" groups after them are not used.
"""

from __future__ import annotations

from bg import http

GAZETTEER_URL = ("https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2022_Gazetteer/"
                 "2022_gaz_cousubs_09.txt")
PLACE_URL = "https://www2.census.gov/econ/bps/Place/Northeast%20Region/ne{year}a.txt"
ID_YEAR = 2007  # first place file with the town code column

# Unit column of each group: (name column, [sf, u2, u34, u5] unit columns).
_OLD = (13, (15, 18, 21, 24))
_NEW = (16, (18, 21, 24, 27))
_KEYS = ("sf", "u2", "u34", "u5")


class UnmappedPlace(ValueError):
    """A place with permits that no town code can be found for."""


def parse_gazetteer(text: str) -> dict[str, str]:
    """Gazetteer text to town code -> 2023 region FIPS (for example 01080 -> 09110)."""
    out: dict[str, str] = {}
    for line in text.splitlines()[1:]:
        cols = line.split("\t")
        if len(cols) < 4 or len(cols[1].strip()) != 10:
            continue
        geoid = cols[1].strip()
        if geoid[:2] != "09" or geoid[5:] == "00000":  # undefined water areas
            continue
        out[geoid[5:]] = geoid[:5]
    return out


def _layout(text: str):
    header = text.splitlines()[0] if text else ""
    return _NEW if "FIPS MCD" in header else _OLD


def _connecticut_rows(text: str):
    for line in text.splitlines():
        cols = line.split(",")
        if len(cols) > 20 and cols[0].strip().isdigit() and len(cols[0].strip()) == 4 and cols[1].strip() == "09":
            yield cols


def place_ids(text: str) -> dict[str, str]:
    """Place ID -> town code, from a 2007 or later place file."""
    if _layout(text) is not _NEW:
        raise ValueError("this place file has no town code column")
    return {cols[2].strip(): cols[6].strip() for cols in _connecticut_rows(text)}


def parse_places(
    text: str, year: int, mcd_region: dict[str, str], ids: dict[str, str]
) -> tuple[dict[str, dict[str, int]], list[str]]:
    """One place file's Connecticut rows to region -> {sf, u2, u34, u5} units.

    Returns the regions and the names of places left out because no town code
    could be found and they had no permits. A place with permits and no town
    code raises UnmappedPlace: it is never guessed.
    """
    name_col, unit_cols = _layout(text)
    new = name_col == _NEW[0]
    out: dict[str, dict[str, int]] = {}
    skipped: list[str] = []
    for cols in _connecticut_rows(text):
        units = {key: int(cols[i]) for key, i in zip(_KEYS, unit_cols)}
        name = cols[name_col].strip()
        town = cols[6].strip() if new else ids.get(cols[2].strip())
        region = mcd_region.get(town) if town else None
        if region is None:
            if any(units.values()):
                raise UnmappedPlace(f"{year}: {name} (ID {cols[2].strip()}) has permits and no town code")
            skipped.append(name)
            continue
        acc = out.setdefault(region, dict.fromkeys(_KEYS, 0))
        for key, value in units.items():
            acc[key] += value
    return out, skipped


def read_gazetteer() -> dict[str, str]:
    return parse_gazetteer(http.fetch(GAZETTEER_URL, cache_key="ct/gaz_cousubs_09.txt").decode("latin-1"))


def read_permits(year: int) -> dict[str, dict[str, int]]:
    """Region -> units for one year before 2023, summed from the town rows."""
    mcd_region = read_gazetteer()
    ids: dict[str, str] = {}
    if year < ID_YEAR:
        ids = place_ids(http.fetch(PLACE_URL.format(year=ID_YEAR), cache_key=f"bps/ne{ID_YEAR}a.txt").decode("latin-1"))
    text = http.fetch(PLACE_URL.format(year=year), cache_key=f"bps/ne{year}a.txt").decode("latin-1")
    out, _skipped = parse_places(text, year, mcd_region, ids)
    return out
