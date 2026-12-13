from pathlib import Path

from bg import http, popest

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
    assert out["09110"][2020] > 0 and min(out["09110"]) == 2020


def test_read_all_fetches_three_files(monkeypatch):
    texts = dict(zip(
        ("pop/co-est00int-tot.csv", "pop/cc-est2020int-agesex-all.csv", "pop/co-est2025-alldata.csv"),
        _texts(),
    ))
    seen = []

    def fake_fetch(url, cache_key=None, **kw):
        seen.append(cache_key)
        return texts[cache_key].encode()

    monkeypatch.setattr(http, "fetch", fake_fetch)
    out = popest.read_all()
    assert sorted(seen) == sorted(texts)
    assert out["48453"][2025] > 0
