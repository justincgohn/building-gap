from pathlib import Path

from bg import ctregions, http, popest

FIX = Path(__file__).parent / "fixtures"


def _texts():
    return (
        (FIX / "popest_2000s_sample.csv").read_text(),
        (FIX / "popest_2010s_sample.csv").read_text(),
        (FIX / "popest_2020s_sample.csv").read_text(),
    )


def test_parse_2000s_reads_2000_to_2009_county_rows_only():
    s00 = popest.parse_2000s(_texts()[0])
    assert sorted(s00["01001"]) == list(range(2000, 2010))
    assert s00["01001"][2000] == 44021
    assert "01000" not in s00  # state row, SUMLEV 40


def test_parse_2010s_maps_year_codes_to_july_1_years():
    s10 = popest.parse_2010s(_texts()[1])
    assert sorted(s10["01001"]) == list(range(2010, 2020))
    assert s10["01001"][2010] == 54828  # YEAR code 2 is July 1, 2010
    assert s10["01001"][2019] == 58251  # YEAR code 11 is July 1, 2019


def test_parse_2020s_reads_all_year_columns():
    s20 = popest.parse_2020s(_texts()[2])
    assert sorted(s20["01001"]) == list(range(2020, 2026))
    assert s20["01001"][2025] == 61920
    assert "01000" not in s20


def test_popest_stitches_three_series():
    out = popest.stitch(*(f(t) for f, t in zip(
        (popest.parse_2000s, popest.parse_2010s, popest.parse_2020s), _texts())))
    years = sorted(out["01001"])
    assert years == list(range(2000, 2026))  # no gap, no duplicate year
    assert out["01001"][2009] == 54135  # 2000s series
    assert out["01001"][2010] == 54828  # 2010s series, not the 2000s series' 54632
    assert out["01001"][2019] == 58251
    assert out["01001"][2020] == 58914  # 2020 vintage, ties to the 2020 census


def test_popest_bedford_city_added_before_2010_only():
    text = _texts()[0]
    raw = {r.split(",")[6]: int(r.split(",")[7]) for r in text.splitlines()[1:]}
    out = popest.stitch(popest.parse_2000s(text), popest.parse_2010s(_texts()[1]), popest.parse_2020s(_texts()[2]))
    assert out["51019"][2000] == raw["Bedford County"] + raw["Bedford city"]
    assert "51515" not in out
    # 2010 and later series already include the city
    assert out["51019"][2012] == popest.parse_2010s(_texts()[1])["51019"][2012]


def test_popest_renames_and_drops():
    out = popest.stitch(*(f(t) for f, t in zip(
        (popest.parse_2000s, popest.parse_2010s, popest.parse_2020s), _texts())))
    assert out["46102"][2000] == 12542  # Shannon County, renamed Oglala Lakota
    assert "46113" not in out
    assert "02261" not in out  # Valdez-Cordova: split in 2019, cannot allocate
    assert "09001" not in out  # Connecticut counties
    assert min(out["02063"]) == 2010  # Chugach: only the 2010s and later series are split
    assert out["09110"][2020] > 0


def test_read_all_fetches_three_files(monkeypatch):
    texts = dict(zip(
        ("pop/co-est00int-tot.csv", "pop/cc-est2020int-agesex-all.csv", "pop/co-est2025-alldata.csv"),
        _texts(),
    ))
    texts.update({
        "ct/gaz_cousubs_09.txt": (FIX / "ct_gazetteer_sample.txt").read_text(),
        "pop/sub-est00int.csv": (FIX / "subest_2000s_sample.csv").read_text(),
        "pop/SUB-EST2020_ALL.csv": (FIX / "subest_2010s_sample.csv").read_text(),
    })
    seen = []

    def fake_fetch(url, cache_key=None, **kw):
        seen.append(cache_key)
        return texts[cache_key].encode()

    monkeypatch.setattr(http, "fetch", fake_fetch)
    out = popest.read_all()
    assert set(seen) == set(texts)
    assert out["48453"][2025] > 0
    assert min(out["09110"]) == 2000  # Connecticut regions rebuilt from towns


def _gaz():
    return ctregions.parse_gazetteer((FIX / "ct_gazetteer_sample.txt").read_text())


def _towns():
    s00 = (FIX / "subest_2000s_sample.csv").read_text(encoding="latin-1")
    s10 = (FIX / "subest_2010s_sample.csv").read_text(encoding="latin-1")
    return popest.merge_towns(popest.parse_towns_2000s(s00, _gaz()), popest.parse_towns_2010s(s10, _gaz()))


def _raw(name, cousub, col):
    import csv
    for row in csv.DictReader(open(FIX / name, encoding="latin-1")):
        if row["SUMLEV"] == "061" and row["COUSUB"] == cousub:
            return int(row[col])


def test_town_population_sums_by_region_and_keeps_old_county():
    towns = _towns()
    # Capitol region: Andover (Tolland, 09013) and Avon (Hartford, 09003)
    cap = towns["09110"][2005]
    assert cap == {
        "09013": _raw("subest_2000s_sample.csv", "01080", "POPESTIMATE2005"),
        "09003": _raw("subest_2000s_sample.csv", "02060", "POPESTIMATE2005"),
    }
    # Southeastern region: Groton and Stonington, both New London County
    assert towns["09180"][2015] == {
        "09011": _raw("subest_2010s_sample.csv", "34250", "POPESTIMATE2015")
        + _raw("subest_2010s_sample.csv", "73770", "POPESTIMATE2015")
    }


def test_town_years_come_from_one_file_each():
    towns = _towns()
    assert sorted(towns["09110"]) == list(range(2000, 2021))
    # 2010 is the 2010s file's figure, not the 2000s file's POPESTIMATE2010
    assert towns["09110"][2010]["09013"] == _raw("subest_2010s_sample.csv", "01080", "POPESTIMATE2010")


def test_town_population_ignores_non_town_rows():
    towns = _towns()
    total = sum(sum(v.values()) for v in (r[2005] for r in towns.values()))
    assert total == sum(_raw("subest_2000s_sample.csv", c, "POPESTIMATE2005")
                        for c in ("01080", "02060", "01220", "73770", "34250", "57320", "43370"))


def test_region_series_added_for_years_before_2020_only():
    s20 = popest.parse_2020s(_texts()[2])
    base = popest.stitch(popest.parse_2000s(_texts()[0]), popest.parse_2010s(_texts()[1]), s20)
    out = popest.stitch(popest.parse_2000s(_texts()[0]), popest.parse_2010s(_texts()[1]), s20,
                        ct=popest.region_totals(_towns()))
    assert out["09110"][2005] == sum(_towns()["09110"][2005].values())
    assert out["09110"][2020] == base["09110"][2020]  # 2020 on stays with the county file
    assert 2019 in out["09110"] and 2019 not in base["09110"]


# Full Connecticut cuts of the real files (169 towns, 8 counties) so the town
# sums can be checked against the county totals.
def _full():
    gaz = ctregions.parse_gazetteer((FIX / "ct_full_gazetteer.txt").read_text())
    s00 = (FIX / "ct_full_subest_2000s.csv").read_text(encoding="latin-1")
    s10 = (FIX / "ct_full_subest_2010s.csv").read_text(encoding="latin-1")
    towns = popest.merge_towns(popest.parse_towns_2000s(s00, gaz), popest.parse_towns_2010s(s10, gaz))
    counties = popest.merge_counties(
        popest.parse_ct_counties_2000s((FIX / "ct_counties_2000s.csv").read_text()),
        popest.parse_ct_counties_2010s((FIX / "ct_counties_2010s.csv").read_text()),
    )
    return towns, counties


def _by_county(towns, year):
    out = {}
    for by_year in towns.values():
        for county, pop in by_year.get(year, {}).items():
            out[county] = out.get(county, 0) + pop
    return out


def test_ct_county_totals_read_for_2000_to_2019():
    _, counties = _full()
    assert len(counties) == 8
    assert sorted(counties["09001"]) == list(range(2000, 2020))
    assert counties["09001"][2010] == 919717  # YEAR code 2 is July 1, 2010


def test_2000s_town_sums_already_equal_the_county_totals():
    towns, counties = _full()
    for year in range(2000, 2010):
        assert _by_county(towns, year) == {c: v[year] for c, v in counties.items()}, year


def test_2010s_vintage_2020_town_sums_do_not_match_the_intercensal_counties():
    towns, counties = _full()
    assert _by_county(towns, 2019) != {c: v[2019] for c, v in counties.items()}


def test_scaled_towns_sum_to_each_old_county_total_every_year():
    towns, counties = _full()
    scaled = popest.scale_towns(towns, counties)
    for year in range(2000, 2020):
        assert _by_county(scaled, year) == {c: v[year] for c, v in counties.items()}, year


def test_scaled_regions_sum_to_the_intercensal_state_total_every_year():
    towns, counties = _full()
    totals = popest.region_totals(popest.scale_towns(towns, counties))
    assert len(totals) == 9
    for year in range(2000, 2020):
        assert sum(t[year] for t in totals.values()) == sum(v[year] for v in counties.values()), year
    # the false 2014 to 2019 drop is gone: the intercensal state series is about flat
    state = {y: sum(t[y] for t in totals.values()) for y in range(2014, 2020)}
    assert abs(state[2019] - state[2014]) < 10_000


def test_scaling_keeps_whole_people_and_leaves_2020_alone():
    towns, counties = _full()
    scaled = popest.scale_towns(towns, counties)
    assert all(isinstance(p, int) for by_year in scaled.values() for by_c in by_year.values() for p in by_c.values())
    assert scaled["09110"][2020] == towns["09110"][2020]  # no intercensal county figure for 2020 here


def test_scaling_keeps_each_region_share_close_to_the_town_sums():
    towns, counties = _full()
    scaled = popest.scale_towns(towns, counties)
    for region in towns:
        raw = sum(towns[region][2015].values())
        new = sum(scaled[region][2015].values())
        assert abs(new / raw - 1) < 0.03


def test_parse_2000s_keeps_unplaced_rows_aside():
    # Valdez-Cordova (02261) has no 2023 place; the nation still counts it.
    text = _texts()[0]
    row = next(r for r in text.splitlines() if ",Valdez-Cordova" in r).split(",")
    aside: dict = {}
    s00 = popest.parse_2000s(text, unplaced=aside)
    assert "02261" not in s00
    assert aside[2000] == int(row[7])
    assert sorted(aside) == list(range(2000, 2010))


def test_parse_names_reads_county_and_state():
    names = popest.parse_names(_texts()[2])
    assert names["01001"] == ("Autauga County", "AL")
    assert "01000" not in names


def test_parse_names_keeps_latin1_names():
    text = ("SUMLEV,STATE,COUNTY,STNAME,CTYNAME,POPESTIMATE2025\n"
            "050,35,013,New Mexico,Doña Ana County,1\n")
    assert popest.parse_names(text)["35013"] == ("Doña Ana County", "NM")
