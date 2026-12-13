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
    assert sorted(seen) == sorted(texts)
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
