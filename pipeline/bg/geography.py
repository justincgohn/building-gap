"""Map every source FIPS code onto the 2023 county set.

The 2023 set is 3,144 places: the counties and county equivalents in the 50 states
and D.C., with Connecticut's nine planning regions in place of its eight counties.
Every case found in the Census files is listed in CASES and in decision 0005.

to_2023() tells a reader where a source code goes. first_year() tells the
measure step the first data year a 2023 place can be trusted from.
"""

from __future__ import annotations

from bg import config

# State FIPS codes of the 50 states and D.C. Anything else (Puerto Rico, the
# Virgin Islands, the stray 43 and 52 codes in the 2000 permit file) is out.
STATES = frozenset(
    f"{n:02d}" for n in (*range(1, 3), *range(4, 7), *range(8, 14), *range(15, 43), *range(44, 52), *range(53, 57))
)

STATE_ABBR = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE",
    "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA",
    "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
    "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM",
    "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
    "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
    "54": "WV", "55": "WI", "56": "WY",
}

CT_COUNTIES = ("09001", "09003", "09005", "09007", "09009", "09011", "09013", "09015")
CT_REGIONS = ("09110", "09120", "09130", "09140", "09150", "09160", "09170", "09180", "09190")

# First year the permit county file lists the planning regions. Before that
# the regions are summed from towns (bg.ctregions).
CT_REGION_FROM = 2023


def _case(old, new, from_year, kind, note, old_persists=False):
    return {"old": old, "new": new, "from_year": from_year, "kind": kind, "note": note,
            "old_persists": old_persists}


CASES: list[dict] = [
    _case("51515", "51019", config.FIRST_YEAR, "merge",
          "Bedford city VA became part of Bedford County on 2013-07-01. Added to the county for all years."),
    _case("51560", "51005", config.FIRST_YEAR, "merge",
          "Clifton Forge city VA became part of Alleghany County in 2001. Added to the county for all years."),
    _case("46113", "46102", config.FIRST_YEAR, "rename",
          "Shannon County SD was renamed Oglala Lakota County in 2015. Same area."),
    _case("02270", "02158", config.FIRST_YEAR, "rename",
          "Wade Hampton Census Area AK was renamed Kusilvak Census Area in 2015. Same area."),
    # Alaska areas the permit file reports on old boundaries. They cannot be
    # allocated, so the new areas start where the new boundaries start.
    _case("02201", "02198", 2014, "split",
          "Prince of Wales-Outer Ketchikan AK is reported to 2012. Prince of Wales-Hyder starts in 2014."),
    _case("02232", "02105", 2014, "split",
          "Skagway-Hoonah-Angoon AK is reported to 2012. Hoonah-Angoon starts in 2014."),
    _case("02232", "02230", 2014, "split",
          "Skagway-Hoonah-Angoon AK is reported to 2012. Skagway starts in 2014."),
    _case("02280", "02195", 2014, "split",
          "Wrangell-Petersburg AK is reported to 2012. Petersburg starts in 2014."),
    _case("02280", "02275", 2014, "split",
          "Wrangell-Petersburg AK is reported to 2012. Wrangell starts in 2014."),
    _case("02261", "02063", 2023, "split",
          "Valdez-Cordova AK split in 2019. The permit file reports it whole to 2022. Chugach starts in 2023."),
    _case("02261", "02066", 2023, "split",
          "Valdez-Cordova AK split in 2019. The permit file reports it whole to 2022. Copper River starts in 2023."),
    # Broomfield CO was cut from four counties in 2001. The permit file lists
    # it from 2003 and keeps its 2001 and 2002 permits inside the parents,
    # while the population series already use the new lines.
    *(
        _case(parent, "08014", 2003, "split",
              "Broomfield CO was cut from four counties in 2001. Its permits are in the parent counties "
              "before 2003, so the parent and Broomfield both start in 2003.", old_persists=True)
        for parent in ("08001", "08013", "08059", "08123")
    ),
    *(
        _case(old, None, config.FIRST_YEAR, "replace",
              "Connecticut replaced its counties with planning regions. No county maps onto a region, so the "
              "old county has no 2023 place. The regions are rebuilt from towns for 2000 to 2022.")
        for old in CT_COUNTIES
    ),
    *(
        _case(None, new, config.FIRST_YEAR, "replace",
              "Connecticut planning region. Permits and population are summed from towns for 2000 to 2022 "
              "and 2000 to 2019; the county files carry the regions after that.")
        for new in CT_REGIONS
    ),
]

_RENAME_OR_MERGE = {c["old"]: c["new"] for c in CASES if c["kind"] in ("merge", "rename")}
_NO_SUCCESSOR = {c["old"] for c in CASES if c["old"] and c["kind"] in ("split", "replace") and not c["old_persists"]}
# Old codes split into areas the source files do not report before the split.
# Their rows have no 2023 place, but they are still part of the national total.
UNPLACED = frozenset(c["old"] for c in CASES if c["kind"] == "split" and not c["old_persists"])
_FIRST_YEAR: dict[str, int] = {}
for _c in CASES:
    if _c["kind"] in ("split", "replace"):
        for _key in (_c["new"], _c["old"] if _c["old_persists"] else None):
            if _key:
                _FIRST_YEAR[_key] = max(_FIRST_YEAR.get(_key, config.FIRST_YEAR), _c["from_year"])


def to_2023(fips: str, year: int) -> str | None:
    """The 2023 place for a source FIPS code, or None if it has no place.

    `year` is the data year. It is part of the signature because a case can
    depend on it; none of the current cases do. A merge or rename returns the
    new code. A code that was split or replaced, a state total, an unallocated
    balance row, and anything outside the 50 states and D.C. return None.
    """
    if len(fips) != 5 or not fips.isdigit():
        return None
    if fips[:2] not in STATES or fips[2:] == "000":
        return None
    if fips in _RENAME_OR_MERGE:
        return _RENAME_OR_MERGE[fips]
    if fips in _NO_SUCCESSOR:
        return None
    return fips


def first_year(fips: str) -> int:
    """First permit year a 2023 place is on 2023 boundaries (default: first data year)."""
    return _FIRST_YEAR.get(fips, config.FIRST_YEAR)


def first_end_year(fips: str) -> int:
    """First window end year with five permit years on 2023 boundaries."""
    return max(config.FIRST_END_YEAR, first_year(fips) + 4)
