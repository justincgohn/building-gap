from pathlib import Path

from bg import bps, http

FIX = Path(__file__).parent / "fixtures"


def test_bps_reads_imputed_units():
    out = bps.parse((FIX / "bps_2012_sample.txt").read_text(), 2012)
    assert set(out["01001"]) == {"sf", "u2", "u34", "u5"}
    assert all(isinstance(v, int) for v in out["01001"].values())


def test_bps_header_rows_skipped():
    out = bps.parse((FIX / "bps_2012_sample.txt").read_text(), 2012)
    assert all(len(k) == 5 and k.isdigit() for k in out)
    assert "Survey" not in out and "Date" not in out


def test_bps_imputed_differs_from_reported():
    # Texas, Travis County 2012: imputed totals sit in columns 7, 10, 13, 16.
    text = (FIX / "bps_2012_sample.txt").read_text()
    line = next(l for l in text.splitlines() if l.startswith("2012,48,453,"))
    cols = line.split(",")
    out = bps.parse(text, 2012)["48453"]
    assert out == {"sf": int(cols[7]), "u2": int(cols[10]), "u34": int(cols[13]), "u5": int(cols[16])}


def test_bps_merges_bedford_city_into_county():
    text = (FIX / "bps_2012_sample.txt").read_text()
    cols = {l.split(",")[1] + l.split(",")[2]: l.split(",") for l in text.splitlines() if l[:4] == "2012"}
    out = bps.parse(text, 2012)
    assert "51515" not in out
    assert out["51019"]["sf"] == int(cols["51019"][7]) + int(cols["51515"][7])
    assert out["51019"]["u5"] == int(cols["51019"][16]) + int(cols["51515"][16])


def test_bps_drops_unallocated_and_old_areas():
    out = bps.parse((FIX / "bps_2012_sample.txt").read_text(), 2012)
    assert "02000" not in out  # Alaska Balance of State
    assert "02201" not in out  # old borough, no successor allocation
    assert "09001" not in out  # Connecticut county, replaced by planning regions


def test_bps_clifton_forge_into_alleghany():
    text = (FIX / "bps_2001_sample.txt").read_text()
    out = bps.parse(text, 2001)
    assert "51560" not in out
    assert "51005" in out


def test_bps_connecticut_regions_2023():
    out = bps.parse((FIX / "bps_2023_sample.txt").read_text(), 2023)
    assert "09110" in out and "09120" in out


def test_read_year_uses_cache_key(monkeypatch):
    seen = {}

    def fake_fetch(url, cache_key=None, **kw):
        seen["url"] = url
        seen["key"] = cache_key
        return (FIX / "bps_2012_sample.txt").read_bytes()

    monkeypatch.setattr(http, "fetch", fake_fetch)
    monkeypatch.setattr(bps.ctregions, "read_permits", lambda year: {})
    out = bps.read_year(2012)
    assert seen["url"] == "https://www2.census.gov/econ/bps/County/co2012a.txt"
    assert seen["key"] == "bps/co2012a.txt"
    assert "48453" in out


def test_read_year_before_2023_adds_planning_regions_from_towns(monkeypatch):
    co = (FIX / "bps_2012_sample.txt").read_bytes()
    monkeypatch.setattr(bps.ctregions, "read_permits", lambda year: {"09110": {"sf": 7, "u2": 0, "u34": 0, "u5": 0}})
    monkeypatch.setattr(http, "fetch", lambda url, cache_key=None, **kw: co)
    out = bps.read_year(2012)
    assert out["09110"]["sf"] == 7
    assert "09001" not in out


def test_read_year_2023_uses_the_county_file_regions_only(monkeypatch):
    co = (FIX / "bps_2023_sample.txt").read_bytes()

    def boom(year):
        raise AssertionError("town files are not needed from 2023")

    monkeypatch.setattr(bps.ctregions, "read_permits", boom)
    monkeypatch.setattr(http, "fetch", lambda url, cache_key=None, **kw: co)
    assert "09110" in bps.read_year(2023)


def test_bps_keeps_unplaced_old_area_rows_aside():
    # Prince of Wales-Outer Ketchikan (02201) has no 2023 place; its permits
    # still belong in the national total.
    text = (FIX / "bps_2012_sample.txt").read_text()
    aside: dict = {}
    out = bps.parse(text, 2012, unplaced=aside)
    assert "02201" not in out
    line = next(l for l in text.splitlines() if l.startswith("2012,02,201,"))
    cols = line.split(",")
    assert aside == {"sf": int(cols[7]), "u2": int(cols[10]), "u34": int(cols[13]), "u5": int(cols[16])}


def test_bps_unplaced_ignores_balance_rows():
    text = "2012,02,000,4,9,Alaska Balance of State," + ",".join(["5"] * 24) + "\n"
    aside: dict = {}
    bps.parse(text, 2012, unplaced=aside)
    assert aside == {}
