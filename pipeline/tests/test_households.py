import json

import pytest

from bg import households, http


def test_households_interpolates_between_points():
    points = {"48453": {2000: (2.0, 100), 2010: (3.0, 200)}}
    out = households.fill(points, range(2000, 2011))
    assert out["48453"][2000] == (2.0, 100)
    assert out["48453"][2005] == (2.5, 150)
    assert out["48453"][2010] == (3.0, 200)


def test_households_carries_latest_forward():
    points = {"48453": {2000: (2.0, 100), 2020: (2.2, 120)}}
    out = households.fill(points, range(2018, 2026))
    assert out["48453"][2025] == (2.2, 120)
    assert out["48453"][2021] == (2.2, 120)


def test_households_carries_earliest_back():
    out = households.fill({"09110": {2020: (2.4, 50)}}, range(2018, 2022))
    assert out["09110"][2018] == (2.4, 50)


def test_2020_takes_the_acs_value_not_the_census_value():
    acs = {"01001": {2019: (2.7, 20000), 2020: (2.65, 21000), 2021: (2.6, 21500)}}
    dec = {"01001": {2020: (2.55, 20500)}}
    out = households.bridge_points(acs, dec)
    assert out["01001"][2020] == (2.65, 21000)
    assert out["01001"][2021] == (2.6, 21500)


def test_2010_takes_the_acs_value_not_the_census_value():
    acs = {"01001": {2009: (2.7, 20000), 2010: (2.9, 21000), 2011: (2.8, 21500)}}
    dec = {"01001": {2010: (2.6, 20500)}}
    out = households.bridge_points(acs, dec)
    assert out["01001"][2010] == (2.9, 21000)


def test_2000_point_is_bridged_to_the_acs_level():
    # Census 2000 size 2.0 times (ACS 2010 size 2.6 / Census 2010 size 2.5).
    acs = {"01001": {2009: (2.7, 900), 2010: (2.6, 1000)}}
    dec = {"01001": {2000: (2.0, 800), 2010: (2.5, 1010)}}
    out = households.bridge_points(acs, dec)
    assert out["01001"][2000] == (2.08, 800)  # households are not scaled
    assert out["01001"][2010] == (2.6, 1000)


def test_2000_point_is_unscaled_when_a_bridge_value_is_missing():
    no_acs_2010 = households.bridge_points({"01001": {2011: (2.6, 1000)}},
                                           {"01001": {2000: (2.0, 800), 2010: (2.5, 1010)}})
    assert no_acs_2010["01001"][2000] == (2.0, 800)
    no_census_2010 = households.bridge_points({"01001": {2010: (2.6, 1000)}},
                                              {"01001": {2000: (2.0, 800)}})
    assert no_census_2010["01001"][2000] == (2.0, 800)


def test_census_point_fills_a_year_with_no_acs_value():
    out = households.bridge_points({"02063": {2023: (2.4, 300)}}, {"02063": {2020: (2.5, 280)}})
    assert out["02063"] == {2020: (2.5, 280), 2023: (2.4, 300)}


def test_bridged_series_has_no_step_at_2020():
    acs = {"01001": {y: (round(2.70 - 0.01 * (y - 2009), 6), 1000) for y in range(2009, 2025)}}
    dec = {"01001": {2000: (2.6, 900), 2010: (2.62, 950), 2020: (2.50, 990)}}
    out = households.fill(households.bridge_points(acs, dec), range(2000, 2026))
    steps = [out["01001"][y][0] - out["01001"][y - 1][0] for y in range(2010, 2026)]
    assert all(-0.0101 < d <= 0 for d in steps)


def test_parse_decennial_2000_and_2010():
    rows = [["NAME", "P017001", "P015001", "state", "county"],
            ["Autauga County, Alabama", "2.70", "15039", "01", "001"],
            ["Bedford city, Virginia", "2.30", "2600", "51", "515"]]
    out = households.parse_api(json.dumps(rows), size="P017001", count="P015001", year=2000)
    assert out["01001"] == (2.70, 15039)
    # Bedford city merges into Bedford County; no county row here, so it stands alone
    assert out["51019"] == (2.30, 2600)


def test_parse_dhc_2020_computes_size_from_household_population():
    rows = [["NAME", "H8_001N", "H9_001N", "state", "county"],
            ["Autauga County, Alabama", "57000", "21000", "01", "001"]]
    out = households.parse_api(json.dumps(rows), pop="H8_001N", count="H9_001N", year=2020)
    assert out["01001"][1] == 21000
    assert out["01001"][0] == pytest.approx(57000 / 21000)


def test_parse_acs_skips_missing_values():
    rows = [["NAME", "B25010_001E", "B11001_001E", "state", "county"],
            ["A County", "-666666666", "100", "01", "001"],
            ["B County", "2.5", "-666666666", "01", "003"],
            ["C County", "2.5", None, "01", "005"],
            ["D County", "2.5", "40", "01", "007"]]
    out = households.parse_api(json.dumps(rows), size="B25010_001E", count="B11001_001E", year=2015)
    assert list(out) == ["01007"]


def test_merge_weights_by_households():
    rows = [["NAME", "P017001", "P015001", "state", "county"],
            ["Bedford County, Virginia", "2.60", "1000", "51", "019"],
            ["Bedford city, Virginia", "2.00", "1000", "51", "515"]]
    out = households.parse_api(json.dumps(rows), size="P017001", count="P015001", year=2000)
    assert out["51019"] == (2.30, 2000)


def test_html_error_page_is_not_cached(monkeypatch, tmp_path):
    from bg import config

    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    cached = tmp_path / "raw" / "census" / "x.json"
    cached.parent.mkdir(parents=True)
    cached.write_bytes(b"cached junk")
    monkeypatch.setattr(http, "fetch", lambda url, cache_key=None, **kw: b"<html>Missing Key</html>")
    with pytest.raises(households.CensusKeyError):
        households.get_json("2020/dec/dhc", "H9_001N", "census/x.json")
    assert not cached.exists()


def test_api_key_added_from_environment(monkeypatch):
    seen = {}

    def fake_fetch(url, cache_key=None, **kw):
        seen["url"] = url
        seen["key"] = cache_key
        return b"[[\"NAME\"]]"

    monkeypatch.setattr(http, "fetch", fake_fetch)
    monkeypatch.setenv("CENSUS_API_KEY", "abc123")
    households.get_json("2000/dec/sf1", "P017001,P015001", "census/y.json")
    assert "key=abc123" in seen["url"]
    assert "abc123" not in seen["key"]
    monkeypatch.delenv("CENSUS_API_KEY")
    households.get_json("2000/dec/sf1", "P017001,P015001", "census/y.json")
    assert "key=" not in seen["url"]


def test_read_all_builds_points_and_fills(monkeypatch):
    def fake_get(path, get, cache_key):
        if path == "2000/dec/sf1":
            return [["NAME", "P017001", "P015001", "state", "county"], ["x", "2.0", "100", "48", "453"]]
        if path == "2010/dec/sf1":
            return [["NAME", "H012001", "P018001", "state", "county"], ["x", "3.0", "200", "48", "453"]]
        if path == "2020/dec/dhc":
            return [["NAME", "H8_001N", "H9_001N", "state", "county"], ["x", "600", "300", "48", "453"]]
        return [["NAME", "B25010_001E", "B11001_001E", "state", "county"], ["x", "2.5", "250", "48", "453"]]

    monkeypatch.setattr(households, "get_json", fake_get)
    out = households.read_all(range(2000, 2026), acs_last=2024, ct_weights={})
    bridged = round(2.0 * 2.5 / 3.0, 6)  # census 2000 times ACS 2010 over census 2010
    assert out["48453"][2000] == (bridged, 100)
    assert out["48453"][2010] == (2.5, 250)  # the ACS, not the census
    assert out["48453"][2020] == (2.5, 250)  # the ACS, not the census
    assert out["48453"][2024] == (2.5, 250)
    assert out["48453"][2025] == (2.5, 250)  # carried forward
    assert out["48453"][2005][0] == pytest.approx(bridged + (2.5 - bridged) * 5 / 9, abs=1e-4)
    assert out["48453"][2005][1] == round(100 + 150 * 5 / 9)  # households: census 2000 to ACS 2009


# The Census API needs a key, so these tables are small hand-made tables in the
# API's layout, not cuts from the real tables.
def _ct_table():
    return [["NAME", "B25010_001E", "B11001_001E", "state", "county"],
            ["Tolland County", "2.6", "1000", "09", "013"],
            ["Hartford County", "2.4", "4000", "09", "003"],
            ["Travis County", "2.5", "100", "48", "453"]]


def test_parse_api_can_keep_connecticut_counties_under_their_own_code():
    out = households.parse_api(_ct_table(), year=2015, size="B25010_001E", count="B11001_001E", ct_counties=True)
    assert out == {"09013": (2.6, 1000), "09003": (2.4, 4000)}
    plain = households.parse_api(_ct_table(), year=2015, size="B25010_001E", count="B11001_001E")
    assert set(plain) == {"48453"}  # the default still drops them


def test_regions_get_a_population_weighted_old_county_size():
    # Region 09110: 3,000 people in Tolland (size 2.6) and 9,000 in Hartford (size 2.4).
    weights = {"09110": {2015: {"09013": 3000, "09003": 9000}}}
    points = {"09013": {2015: (2.6, 1000)}, "09003": {2015: (2.4, 4000)}}
    out = households.derive_regions(points, weights)
    households_ = 3000 / 2.6 + 9000 / 2.4
    assert out["09110"][2015][1] == round(households_)
    assert out["09110"][2015][0] == pytest.approx(12000 / households_, abs=1e-6)
    assert 2.4 < out["09110"][2015][0] < 2.6


def test_region_weights_use_the_nearest_year_available():
    weights = {"09110": {2019: {"09013": 1000}, 2020: {"09013": 2000}}}
    points = {"09013": {2022: (2.5, 10)}}
    out = households.derive_regions(points, weights)
    assert out["09110"][2022][1] == 800  # 2,000 people / 2.5, from the 2020 weights


def test_a_region_year_missing_an_old_county_is_skipped():
    weights = {"09110": {2015: {"09013": 3000, "09003": 9000}}}
    out = households.derive_regions({"09013": {2015: (2.6, 1000)}}, weights)
    assert "09110" not in out


def test_regions_own_points_beat_derived_points():
    derived = {"09110": {2021: (2.5, 100), 2022: (2.5, 100)}}
    own = {"09110": {2022: (2.4, 90)}}
    out = households.combine_points(derived, own)
    assert out["09110"] == {2021: (2.5, 100), 2022: (2.4, 90)}


def test_read_all_builds_connecticut_regions_from_old_counties(monkeypatch):
    def fake_get(path, get, cache_key):
        if path.startswith("2022/acs/acs5"):  # the first ACS file with planning regions
            return [["NAME", "B25010_001E", "B11001_001E", "state", "county"], ["x", "2.2", "500", "09", "110"]]
        if path == "2010/dec/sf1":
            return [["NAME", "H012001", "P018001", "state", "county"], ["x", "2.5", "1000", "09", "013"]]
        if path == "2000/dec/sf1":
            return [["NAME", "P017001", "P015001", "state", "county"]]
        if path == "2020/dec/dhc":
            return [["NAME", "H8_001N", "H9_001N", "state", "county"]]
        return [["NAME", "B25010_001E", "B11001_001E", "state", "county"]]

    monkeypatch.setattr(households, "get_json", fake_get)
    weights = {"09110": {2010: {"09013": 5000}}}
    out = households.read_all(range(2009, 2025), acs_last=2024, ct_weights=weights)
    assert out["09110"][2010] == (2.5, 2000)  # derived: 5,000 people at size 2.5
    assert out["09110"][2022] == (2.2, 500)  # the region's own ACS point wins
    assert out["09110"][2009] == (2.5, 2000)  # carried back
