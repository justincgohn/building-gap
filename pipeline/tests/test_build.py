"""The build on a tiny synthetic run: contract shapes, national sums, no NaN."""

import dataclasses
import json
import math

import pytest

from bg import build, geography, measure

YEARS = range(2000, 2009)  # 2000 to 2008, so windows end 2005 to 2008
BROOMFIELD = "08014"
PARENTS = ("08001", "08013", "08059", "08123")
TRAVIS, WILLIAMSON, PHILA, CHUGACH = "48453", "48491", "42101", "02063"
COUNTIES = (BROOMFIELD, *PARENTS, TRAVIS, WILLIAMSON, PHILA, CHUGACH)


def _units(seed: int) -> dict[str, int]:
    return {"sf": 10 * seed, "u2": seed, "u34": 2 * seed, "u5": 5 * seed}


def _inputs() -> build.Inputs:
    bps = {}
    for y in YEARS:
        rows = {}
        for i, f in enumerate(COUNTIES):
            if f == BROOMFIELD and y < 2003:
                continue  # its permits sit in the parents before 2003
            if f == CHUGACH:
                continue  # reported inside Valdez-Cordova
            if f == PHILA and y == 2004:
                continue  # no row: counts as zero
            rows[f] = _units(i + y - 1999)
        bps[y] = rows
    pop, hh = {}, {}
    for i, f in enumerate(COUNTIES):
        base = 50_000 * (i + 1)
        pop[f] = {y: base + 700 * (y - 2000) * (1 if i % 3 else -1) for y in YEARS}
        hh[f] = {y: (2.4 + 0.05 * i, round(base / (2.4 + 0.05 * i))) for y in YEARS}
    # Chugach has population only from the last year; before that its people
    # are in Valdez-Cordova, an old area with no 2023 place (unplaced_pop).
    pop[CHUGACH] = {2008: 7_000}
    names = {f: (f"County {f}", geography.STATE_ABBR[f[:2]]) for f in COUNTIES}
    metros = {
        "12420": {"name": "Austin-Round Rock-San Marcos, TX", "counties": [TRAVIS, WILLIAMSON],
                  "short": ["Austin", "Round Rock", "San Marcos"]},
        "19740": {"name": "Denver-Aurora-Centennial, CO", "counties": sorted([BROOMFIELD, *PARENTS]),
                  "short": ["Denver", "Aurora", "Centennial"]},
    }
    return build.Inputs(
        bps=bps, pop=pop, hh=hh, metros=metros, names=names,
        unplaced_bps={y: _units(3) for y in YEARS},
        unplaced_pop={y: 9_000 for y in YEARS if y < 2008},
        acs_last=2008, generated="2026-12-13",
    )


@pytest.fixture(scope="module")
def out():
    return build.assemble(_inputs())


def test_contract_shapes(out):
    assert set(out) == {"meta", "places", "windows", "annual"}
    meta, places, windows, annual = out["meta"], out["places"], out["windows"], out["annual"]

    assert meta["years"] == list(YEARS)
    assert meta["end_years"] == list(range(2005, 2009))
    assert meta["classes"] == {"gap": measure.GAP_CUTS, "rate": measure.RATE_BREAKS}
    assert meta["data_through"] == {"bps": 2008, "popest": 2008, "acs": 2008}
    assert meta["generated"] == "2026-12-13"
    for src in meta["sources"].values():
        assert set(src) == {"publisher", "series", "url"}

    keys = {"us", "m12420", "m19740", *COUNTIES}
    assert set(places) == keys
    assert set(windows["places"]) == keys
    assert set(annual["places"]) == keys
    assert windows["end_years"] == meta["end_years"]
    assert annual["years"] == meta["years"]
    for key in keys:
        w = windows["places"][key]
        assert set(w) == {"p", "n", "pop"}
        assert all(len(v) == len(meta["end_years"]) for v in w.values())
        a = annual["places"][key]
        assert set(a) == {"sf", "u24", "u5", "pop"}
        assert all(len(v) == len(meta["years"]) for v in a.values())

    assert places["us"] == {"name": "United States", "kind": "nation", "state": None}
    travis = places[TRAVIS]
    assert travis["kind"] == "county" and travis["state"] == "TX" and travis["metro"] == "m12420"
    assert "metro" not in places[PHILA]
    austin = places["m12420"]
    assert austin["kind"] == "metro" and austin["state"] == "TX"
    assert austin["counties"] == [TRAVIS, WILLIAMSON]
    assert austin["short"] == ["Austin", "Round Rock", "San Marcos"]


def test_window_values_come_from_measure(out):
    i = _inputs()
    data = measure.place_inputs(TRAVIS, i.bps, i.pop, i.hh)
    p, n, pop = measure.window(data["permits"], data["pop"], data["hh_size"], 2008)
    w = out["windows"]["places"][TRAVIS]
    assert (w["p"][-1], w["n"][-1], w["pop"][-1]) == (p, n, pop)


# Chugach has no permit row in these years, so it adds no permits to the
# nation. Leaving it out of the permit sums keeps windows where every other
# county is available. Population sums use every county.
SUMMED = tuple(f for f in COUNTIES if f != CHUGACH)


def test_county_sums_match_national(out):
    w, a = out["windows"], out["annual"]
    ends, years = w["end_years"], a["years"]
    us = w["places"]["us"]
    i = _inputs()
    checked_p = checked_pop = 0
    for k, end in enumerate(ends):
        assert us["p"][k] is not None and us["n"][k] is not None and us["pop"][k] is not None
        counties = [w["places"][f] for f in SUMMED]
        p_vals = [c["p"][k] for c in counties]
        pop_vals = [w["places"][f]["pop"][k] for f in COUNTIES]
        unplaced_p = sum(sum(i.unplaced_bps[y].values()) for y in measure.window_years(end))
        if all(v is not None for v in p_vals):
            assert sum(p_vals) + unplaced_p == us["p"][k]
            checked_p += 1
        if all(v is not None for v in pop_vals):
            assert sum(pop_vals) + i.unplaced_pop.get(end, 0) == us["pop"][k]
            checked_pop += 1
    assert checked_p == 2 and checked_pop == 1  # windows ending 2007 and 2008; pop in 2008
    # Broomfield and its parents are not available before 2007, but the nation
    # still holds their permits: every county's raw permits are in it.
    for k, end in enumerate(ends):
        raw = sum(sum(sum(r.values()) for r in i.bps[y].values()) for y in measure.window_years(end))
        assert us["p"][k] == raw + sum(sum(i.unplaced_bps[y].values()) for y in measure.window_years(end))

    usa = a["places"]["us"]
    for k, y in enumerate(years):
        rows = i.bps[y].values()
        assert usa["sf"][k] == sum(r["sf"] for r in rows) + i.unplaced_bps[y]["sf"]
        assert usa["u24"][k] == sum(r["u2"] + r["u34"] for r in rows) + i.unplaced_bps[y]["u2"] + i.unplaced_bps[y]["u34"]
        assert usa["u5"][k] == sum(r["u5"] for r in rows) + i.unplaced_bps[y]["u5"]
        for key in ("sf", "u24", "u5", "pop"):
            vals = [a["places"][f][key][k] for f in (COUNTIES if key == "pop" else SUMMED)]
            if all(v is not None for v in vals):
                extra = i.unplaced_pop.get(y, 0) if key == "pop" else (
                    i.unplaced_bps[y]["sf"] if key == "sf" else
                    i.unplaced_bps[y]["u2"] + i.unplaced_bps[y]["u34"] if key == "u24" else i.unplaced_bps[y]["u5"])
                assert sum(vals) + extra == usa[key][k], (key, y)


def test_national_need_uses_weighted_size_at_both_ends(out):
    i = _inputs()
    end = 2008

    def size(year):
        homes = {f: i.hh[f][year][1] for f in COUNTIES if year in i.hh[f]}
        return sum(i.hh[f][year][0] * homes[f] for f in homes) / sum(homes.values())

    us = out["windows"]["places"]["us"]
    k = out["windows"]["end_years"].index(end)
    assert us["pop"][k] == sum(i.pop[f][end] for f in COUNTIES)
    start = sum(i.pop[f].get(end - 5, 0) for f in COUNTIES) + i.unplaced_pop[end - 5]
    assert us["n"][k] == measure.needed(us["pop"][k], size(end), start, size(end - 5))


def test_unavailable_windows_and_notes(out):
    places, w = out["places"], out["windows"]
    ends = w["end_years"]
    for f in (BROOMFIELD, *PARENTS):
        assert places[f]["unavailable_before"] == 2007
        assert places[f]["note"]
        vals = w["places"][f]
        for k, end in enumerate(ends):
            assert (vals["p"][k] is None) == (end < 2007)
            assert (vals["n"][k] is None) == (end < 2007)
    assert places["m19740"]["unavailable_before"] == 2007 and places["m19740"]["note"]
    assert "unavailable_before" not in places["m12420"]
    # Chugach has no population in these years and no permits before 2023.
    assert places[CHUGACH]["unavailable_before"] == 2027
    assert all(v is None for v in w["places"][CHUGACH]["p"])
    assert "unavailable_before" not in places[TRAVIS] and "note" not in places[TRAVIS]
    # Philadelphia's missing 2004 row counts as zero, not as not available.
    assert all(v is not None for v in w["places"][PHILA]["p"])
    k = out["annual"]["years"].index(2004)
    assert out["annual"]["places"][PHILA]["sf"][k] == 0
    # Before Broomfield's first year its annual permits are not available.
    assert out["annual"]["places"][BROOMFIELD]["sf"][0] is None


def test_every_geography_case_has_a_note():
    for case in geography.CASES:
        if case["new"]:
            assert build.place_note(case["new"]), case["new"]
        if case["old_persists"]:
            assert build.place_note(case["old"]), case["old"]
    for note in (build.place_note(c["new"]) for c in geography.CASES if c["new"]):
        assert "—" not in note and note.count(". ") == 0 and note.endswith(".")


def test_no_nan_in_output(out):
    def walk(x):
        if isinstance(x, float):
            assert math.isfinite(x)
        elif isinstance(x, dict):
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    for payload in out.values():
        walk(payload)
        json.dumps(payload, allow_nan=False)
    for key, place in out["places"].items():
        assert place["name"], key


def test_write_files_are_compact_json(tmp_path, out):
    sizes = build.write(out, tmp_path)
    assert set(sizes) == {"meta.json", "places.json", "windows.json", "annual.json"}
    data = json.loads((tmp_path / "windows.json").read_text(encoding="utf-8"))
    assert data == json.loads(json.dumps(out["windows"]))
    assert "NaN" not in (tmp_path / "annual.json").read_text()


def test_check_classes_passes_and_stops(out):
    # On fixed values the cuts agree; on others the build stops with a clear error.
    values = [float(v) for v in range(-100, 100)]
    cuts = measure.class_cuts(values)
    build.check_classes(values, [abs(v) for v in values], cuts, measure.rate_breaks([abs(v) for v in values]))
    with pytest.raises(build.BuildError, match="GAP_CUTS"):
        build.check_classes(values, [abs(v) for v in values], [-1, -0.5, 0.5, 1],
                            measure.rate_breaks([abs(v) for v in values]))
    with pytest.raises(build.BuildError, match="RATE_BREAKS"):
        build.check_classes(values, [abs(v) for v in values], cuts, [1, 2, 3, 4])


def test_check_shapes(out):
    ids = [f for f, p in out["places"].items() if p["kind"] == "county"]
    topo = {"objects": {"counties": {"geometries": [{"id": f} for f in ids]}, "states": {}}}
    build.check_shapes(topo, out["places"])
    topo["objects"]["counties"]["geometries"].pop()
    topo["objects"]["counties"]["geometries"].append({"id": "99999"})
    with pytest.raises(build.BuildError, match="99999"):
        build.check_shapes(topo, out["places"])


def test_national_check_reports_differences():
    lines = build.national_check({2024: 1_000, 2023: 900}, {2024: 1_010, 2023: 900})
    assert any("2024" in line and "-10" in line for line in lines)
    assert any("2023" in line and " 0" in line for line in lines)


def test_parse_us_total():
    text = ("Survey,FIPS,Region,Division,State\nDate,State,Code,Code,Name\n \n"
            "202499,01,3,6,Alabama," + ",".join(["1"] * 24) + "\n"
            "202499,US,0,0,United States,5,100,0,3,20,0,1,4,0,2,50,0," + ",".join(["9"] * 12) + "\n")
    assert build.parse_us_total(text) == 174


def test_cli_build_calls_run(monkeypatch):
    from bg import cli
    called = {}
    monkeypatch.setattr(build, "run", lambda **kw: called.setdefault("run", True))
    assert cli.main(["build"]) == 0
    assert called == {"run": True}


def test_cli_reports_a_failed_check(monkeypatch, capsys):
    from bg import cli

    def boom(**kw):
        raise build.BuildError("class cuts differ")
    monkeypatch.setattr(build, "run", boom)
    assert cli.main(["build"]) == 1
    assert "class cuts differ" in capsys.readouterr().err


def test_meta_names_the_last_acs_year_when_household_size_is_carried_forward():
    """The site's default window is the latest end year with real ACS household
    size, read from meta.data_through.acs, so the build must write it even when
    permits and population run a year past it."""
    meta = build.assemble(dataclasses.replace(_inputs(), acs_last=2007))["meta"]
    assert meta["data_through"] == {"bps": 2008, "popest": 2008, "acs": 2007}
    assert meta["end_years"][-1] == 2008
