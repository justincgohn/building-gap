"""Write site/data: meta, places, windows and annual JSON (Published data contracts).

assemble() turns the readers' output into the four payloads. It never computes
homes needed itself: every window goes through measure.window, and metros and
the nation get their inputs from measure.aggregate_metro.

The nation ("us") sums every county and the old Alaska areas with no 2023
place. It leaves out balance-of-state permit rows, so its permits run 0.03 to
0.22 percent below the Census U.S. total (under 0.25 percent in every year; see
the data dictionary). Its permits and population are the sums over every
county's source data, including years in which a county is not on 2023 lines
(Broomfield's parents before 2003) and the old areas (geography.UNPLACED). Its
household size is household weighted, as for a metro.

run() fetches everything, assembles, checks the class cuts and the map shapes,
writes the files and returns the summary lines.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import urllib.error
from dataclasses import dataclass
from pathlib import Path

from bg import bps, cbsa, config, geography, households, http, measure, popest

FILES = ("meta.json", "places.json", "windows.json", "annual.json")
CLASS_CHECK_END = 2024  # the window the fixed cuts and breaks were set on

SOURCES = {
    "bps": {
        "publisher": "U.S. Census Bureau",
        "series": "Building Permits Survey, county annual files",
        "url": "https://www2.census.gov/econ/bps/County/",
    },
    "bps_places": {
        "publisher": "U.S. Census Bureau",
        "series": "Building Permits Survey, Northeast place annual files (Connecticut towns before 2023)",
        "url": "https://www2.census.gov/econ/bps/Place/Northeast%20Region/",
    },
    "popest": {
        "publisher": "U.S. Census Bureau",
        "series": "Population Estimates Program, county intercensal 2000 to 2010 and 2010 to 2020, Vintage 2025",
        "url": "https://www2.census.gov/programs-surveys/popest/datasets/",
    },
    "acs": {
        "publisher": "U.S. Census Bureau",
        "series": "American Community Survey 5-year estimates, tables B25010 and B11001",
        "url": "https://api.census.gov/data/",
    },
    "decennial": {
        "publisher": "U.S. Census Bureau",
        "series": "2000 and 2010 Census Summary File 1, 2020 Census Demographic and Housing Characteristics",
        "url": "https://api.census.gov/data/",
    },
    "cbsa": {
        "publisher": "U.S. Census Bureau",
        "series": "Core based statistical area delineation, July 2023 (OMB Bulletin 23-01)",
        "url": cbsa.URL,
    },
    "shapes": {
        "publisher": "U.S. Census Bureau",
        "series": "Cartographic boundary file, counties, 2023, 1:20,000,000",
        "url": "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_20m.zip",
    },
}


class BuildError(RuntimeError):
    """A check failed. The files are not written."""


@dataclass
class Inputs:
    """Everything assemble() needs, in the readers' shapes."""

    bps: dict[int, dict[str, dict[str, int]]]  # year -> FIPS -> {sf, u2, u34, u5}
    pop: dict[str, dict[int, int]]  # popest.read_all()
    hh: dict[str, dict[int, tuple[float, int]]]  # households.read_all()
    metros: dict[str, dict]  # cbsa.read_2023()
    names: dict[str, tuple[str, str]]  # popest.read_names()
    unplaced_bps: dict[int, dict[str, int]]  # year -> units of old areas with no 2023 place
    unplaced_pop: dict[int, int]  # year -> population of those areas
    acs_last: int
    generated: str  # YYYY-MM-DD


# One plain sentence per geography case (geography.CASES), keyed by 2023 FIPS.
_NOTES = {
    "51019": "Includes Bedford city, which became part of the county in 2013, in every year.",
    "51005": "Includes Clifton Forge city, which became part of the county in 2001, in every year.",
    "46102": "Called Shannon County until 2015, with the same area.",
    "02158": "Called Wade Hampton Census Area until 2015, with the same area.",
    "08014": "Broomfield County was formed from four counties in 2001, and the permit file counts it "
             "on its own only from 2003.",
}
_BROOMFIELD_PARENT = ("Until 2003 the permit file counted part of what is now Broomfield County in this "
                      "county, so earlier years are not on today's lines.")
_SPLIT = "Permits for this area are reported on today's lines only from {year}."
_CT_REGION = ("Connecticut replaced its counties with planning regions, so figures for years before the "
              "Census used the regions are summed from this region's towns.")


def place_note(fips: str) -> str | None:
    """The one-sentence geography note for a 2023 place, or None."""
    if fips in _NOTES:
        return _NOTES[fips]
    for case in geography.CASES:
        if case["old_persists"] and case["old"] == fips:
            return _BROOMFIELD_PARENT
        if case["new"] == fips:
            if case["kind"] == "replace":
                return _CT_REGION
            if case["kind"] == "split":
                return _SPLIT.format(year=case["from_year"])
    return None


def _total(units: dict[str, int] | None) -> int:
    return sum(units.values()) if units else 0


def _annual_row(units: dict[str, int] | None) -> tuple[int, int, int]:
    u = units or {}
    return u.get("sf", 0), u.get("u2", 0) + u.get("u34", 0), u.get("u5", 0)


def _windows(data: dict, ends: list[int]) -> dict[str, list]:
    """p, n and pop for each end year. A window missing p or n has both null."""
    out = {"p": [], "n": [], "pop": []}
    for end in ends:
        p, n, pop = measure.window(data["permits"], data["pop"], data["hh_size"], end)
        if p is None or n is None:
            p = n = None
        out["p"].append(p)
        out["n"].append(n)
        out["pop"].append(pop)
    return out


def _first_available(w: dict[str, list], ends: list[int]) -> int | None:
    for end, p in zip(ends, w["p"]):
        if p is not None:
            return end
    return None


def _last_year(i: Inputs) -> int:
    last_pop = max(y for by_year in i.pop.values() for y in by_year)
    return min(max(i.bps), last_pop)


def assemble(i: Inputs) -> dict[str, dict]:
    last = _last_year(i)
    years = list(range(config.FIRST_YEAR, last + 1))
    ends = list(range(config.FIRST_END_YEAR, last + 1))
    bps_in = {y: i.bps[y] for y in years}
    counties = sorted(f for f, by_year in i.pop.items() if last in by_year)
    missing_names = [f for f in counties if f not in i.names]
    if missing_names:
        raise BuildError(f"no name for county {missing_names[0]}")

    places: dict[str, dict] = {"us": {"name": "United States", "kind": "nation", "state": None}}
    windows: dict[str, dict] = {}
    annual: dict[str, dict] = {}

    # Counties.
    data = {f: measure.place_inputs(f, bps_in, i.pop, i.hh) for f in counties}
    county_place: dict[str, dict] = {}
    for f in counties:
        name, state = i.names[f]
        place: dict = {"name": name, "kind": "county", "state": state}
        w = _windows(data[f], ends)
        first = _first_available(w, ends)
        start = geography.first_year(f)
        windows[f] = w
        rows = [_annual_row(bps_in[y].get(f)) if y >= start else (None, None, None) for y in years]
        annual[f] = {
            "sf": [r[0] for r in rows],
            "u24": [r[1] for r in rows],
            "u5": [r[2] for r in rows],
            "pop": [i.pop[f].get(y) for y in years],
        }
        before = None
        if first is None:
            before = max(geography.first_end_year(f), last + 1)
        elif first > config.FIRST_END_YEAR:
            before = first
        note = place_note(f)
        if before is not None:
            place["unavailable_before"] = before
            if note is None:
                note = f"Census population or household size is missing for windows before {before}."
        if note:
            place["note"] = note
        county_place[f] = place

    # Metros.
    metro_place: dict[str, dict] = {}
    for code in sorted(i.metros):
        m = i.metros[code]
        key = f"m{code}"
        members = sorted(m["counties"])
        inputs = measure.aggregate_metro(members, data)
        w = _windows(inputs, ends)
        windows[key] = w
        cols = {"sf": [], "u24": [], "u5": [], "pop": []}
        for k in range(len(years)):
            for col in cols:
                vals = [annual[c][col][k] for c in members]
                cols[col].append(None if any(v is None for v in vals) else sum(vals))
        annual[key] = cols
        state = m["name"].rsplit(", ", 1)[-1]
        place = {"name": m["name"], "kind": "metro", "state": state, "counties": members, "short": m["short"]}
        first = _first_available(w, ends)
        if first is None or first > config.FIRST_END_YEAR:
            place["unavailable_before"] = first if first is not None else last + 1
            place["note"] = (f"At least one of its counties is not available for windows before "
                             f"{place['unavailable_before']}.")
        metro_place[key] = place
        for c in members:
            county_place[c]["metro"] = key

    # The nation: every county's permits in every year, plus old areas with no 2023 place.
    nation = {f: {"permits": {y: _total(bps_in[y].get(f)) for y in years},
                  "pop": i.pop.get(f, {}),
                  "hh_size": data[f]["hh_size"],
                  "households": data[f]["households"]} for f in counties}
    nation["_unplaced"] = {"permits": {y: _total(i.unplaced_bps.get(y)) for y in years},
                           "pop": {y: v for y, v in i.unplaced_pop.items() if y in years}}
    us_inputs = measure.aggregate_metro(list(nation), nation, require_all=False)
    windows["us"] = _windows(us_inputs, ends)
    us_rows = []
    for y in years:
        sf = sum(_annual_row(r)[0] for r in bps_in[y].values()) + _annual_row(i.unplaced_bps.get(y))[0]
        u24 = sum(_annual_row(r)[1] for r in bps_in[y].values()) + _annual_row(i.unplaced_bps.get(y))[1]
        u5 = sum(_annual_row(r)[2] for r in bps_in[y].values()) + _annual_row(i.unplaced_bps.get(y))[2]
        us_rows.append((sf, u24, u5, us_inputs["pop"].get(y)))
    annual["us"] = {key: [r[k] for r in us_rows] for k, key in enumerate(("sf", "u24", "u5", "pop"))}
    if any(v is None for v in windows["us"]["p"] + windows["us"]["n"] + windows["us"]["pop"]):
        raise BuildError("the national total is missing a window")

    places.update(metro_place)
    places.update(county_place)
    order = list(places)
    meta = {
        "generated": i.generated,
        "years": years,
        "end_years": ends,
        "classes": {"gap": list(measure.GAP_CUTS), "rate": list(measure.RATE_BREAKS)},
        "data_through": {"bps": last, "popest": last, "acs": i.acs_last},
        "sources": SOURCES,
    }
    return {
        "meta": meta,
        "places": places,
        "windows": {"end_years": ends, "places": {k: windows[k] for k in order}},
        "annual": {"years": years, "places": {k: annual[k] for k in order}},
    }


def county_values(out: dict, end: int) -> tuple[list[float | None], list[float | None]]:
    """Gap per 1,000 and rate per 1,000 for every county in one window."""
    w = out["windows"]
    k = w["end_years"].index(end)
    gaps, rates = [], []
    for key, place in out["places"].items():
        if place["kind"] != "county":
            continue
        v = w["places"][key]
        d = measure.derive(v["p"][k], v["n"][k], v["pop"][k])
        gaps.append(d["gap_per_1k"])
        rates.append(d["rate_per_1k"])
    return gaps, rates


def check_classes(gaps, rates, cuts=measure.GAP_CUTS, breaks=measure.RATE_BREAKS) -> None:
    """Stop if the cuts and breaks from this run's 2024 window differ from the fixed ones."""
    got_cuts, got_breaks = measure.class_cuts(gaps), measure.rate_breaks(rates)
    if list(got_cuts) != list(cuts):
        raise BuildError(f"class cuts from the {CLASS_CHECK_END} county window are {got_cuts}, but "
                         f"measure.GAP_CUTS is {list(cuts)}. Review the data, then update GAP_CUTS "
                         f"and decision 0001 on purpose.")
    if list(got_breaks) != list(breaks):
        raise BuildError(f"rate breaks from the {CLASS_CHECK_END} county window are {got_breaks}, but "
                         f"measure.RATE_BREAKS is {list(breaks)}. Review the data, then update RATE_BREAKS "
                         f"and decision 0001 on purpose.")


def check_shapes(topo: dict, places: dict) -> None:
    """Every county in places has a shape and every shape has a place."""
    shapes = {str(g.get("id")) for g in topo["objects"]["counties"]["geometries"]}
    counties = {k for k, p in places.items() if p["kind"] == "county"}
    extra, lacking = sorted(shapes - counties), sorted(counties - shapes)
    if extra or lacking:
        raise BuildError(f"map shapes and places differ. Shapes with no place: {extra[:10]}. "
                         f"Places with no shape: {lacking[:10]}.")


def parse_us_total(text: str) -> int:
    """Total units in the "United States" row of a BPS state annual file."""
    for line in text.splitlines():
        cols = line.split(",")
        if len(cols) > 16 and cols[4].strip() == "United States":
            return sum(int(cols[c]) for c in (6, 9, 12, 15))
    raise BuildError("no United States row in the state file")


def read_us_total(year: int) -> int:
    url = f"https://www2.census.gov/econ/bps/State/st{year}a.txt"
    return parse_us_total(http.fetch(url, cache_key=f"bps/st{year}a.txt").decode("latin-1"))


def national_check(ours: dict[int, int], published: dict[int, int]) -> list[str]:
    """One line per year: our national permits, the Census U.S. total, and the difference."""
    lines = []
    for y in sorted(ours):
        diff = ours[y] - published[y]
        pct = diff / published[y] * 100 if published[y] else 0.0
        lines.append(f"  {y}  ours {ours[y]:>9,}  Census U.S. {published[y]:>9,}  difference {diff:,} ({pct:+.2f}%)")
    return lines


def write(out: dict, outdir: Path) -> dict[str, int]:
    """Write the four JSON files atomically. Returns file sizes in bytes."""
    outdir.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, key in zip(FILES, ("meta", "places", "windows", "annual")):
        body = json.dumps(out[key], ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        path = outdir / name
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(body + "\n", encoding="utf-8")
        os.replace(tmp, path)
        sizes[name] = path.stat().st_size
    return sizes


def _probe_bps_years() -> dict[int, dict]:
    out = {}
    year = config.FIRST_YEAR
    while year <= dt.date.today().year:
        try:
            out[year] = bps.read_year(year)
        except urllib.error.HTTPError as err:
            if err.code != 404 or year == config.FIRST_YEAR:
                raise
            break
        year += 1
    return out


def _acs_last(start: int = 2024) -> int:
    """Last ACS 5-year year with the county tables. Probes the year after `start`."""
    year = start
    while True:
        try:
            households.get_json(f"{year + 1}/acs/acs5", "B25010_001E,B11001_001E",
                                f"census/acs5_{year + 1}_county.json")
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return year
            raise
        year += 1


def summary(out: dict, sizes: dict[str, int]) -> list[str]:
    places, w = out["places"], out["windows"]
    ends = w["end_years"]
    kinds = {k: sum(1 for p in places.values() if p["kind"] == k) for k in ("county", "metro", "nation")}
    us = w["places"]["us"]
    p, n, pop = us["p"][-1], us["n"][-1], us["pop"][-1]
    d = measure.derive(p, n, pop)
    lines = [
        f"Places: {kinds['county']:,} counties, {kinds['metro']} metros, {kinds['nation']} nation",
        f"Years: {out['meta']['years'][0]} to {out['meta']['years'][-1]}; windows end {ends[0]} to {ends[-1]}",
        f"Nation, five years through {ends[-1]}: permitted {p:,}, needed {n:,}, gap {d['gap']:,} "
        f"({d['gap_per_1k']:.1f} per 1,000 residents), population {pop:,}",
    ]
    for k, end in enumerate(ends):
        if end in (ends[0], 2007, ends[-1]):
            off = [key for key, pl in places.items() if pl["kind"] == "county" and w["places"][key]["p"][k] is None]
            lines.append(f"Counties not available, window ending {end}: {len(off)} {off[:12]}")
    never = [k for k, pl in places.items() if pl["kind"] == "county" and pl.get("unavailable_before", 0) > ends[-1]]
    lines.append(f"Counties with no available window: {len(never)} {never}")
    lines.append("Files: " + ", ".join(f"{name} {size / 1024:,.0f} KB" for name, size in sizes.items()))
    return lines


def run(outdir: Path = config.SITE_DATA, log=print) -> dict:
    log("Reading permits")
    bps_years = _probe_bps_years()
    years = sorted(bps_years)
    log(f"Permit files {years[0]} to {years[-1]}")
    log("Reading population")
    pop = popest.read_all()
    acs_last = _acs_last()
    log(f"Reading household size (ACS through {acs_last})")
    hh = households.read_all(range(config.FIRST_YEAR, years[-1] + 1), acs_last=acs_last)
    inputs = Inputs(
        bps=bps_years, pop=pop, hh=hh, metros=cbsa.read_2023(), names=popest.read_names(),
        unplaced_bps={y: bps.read_unplaced(y) for y in years},
        unplaced_pop=popest.read_unplaced(), acs_last=acs_last,
        generated=dt.date.today().isoformat(),
    )
    out = assemble(inputs)

    gaps, rates = county_values(out, CLASS_CHECK_END)
    check_classes(gaps, rates)
    topo_path = outdir / "counties.topo.json"
    if not topo_path.is_file():
        raise BuildError(f"{topo_path} is missing. Run pipeline/make_shapes.sh first.")
    check_shapes(json.loads(topo_path.read_text()), out["places"])

    ours = dict(zip(out["annual"]["years"],
                    (a + b + c for a, b, c in zip(*(out["annual"]["places"]["us"][k] for k in ("sf", "u24", "u5"))))))
    published = {y: read_us_total(y) for y in ours}
    sizes = write(out, outdir)
    sizes["counties.topo.json"] = topo_path.stat().st_size
    for line in summary(out, sizes):
        log(line)
    log("National permits against the Census U.S. total (state file):")
    for line in national_check(ours, published):
        log(line)
    return out
