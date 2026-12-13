import pytest

from bg import ctregions, http
from pathlib import Path

FIX = Path(__file__).parent / "fixtures"


def _gaz():
    return ctregions.parse_gazetteer((FIX / "ct_gazetteer_sample.txt").read_text())


def _text(name):
    return (FIX / name).read_text(encoding="latin-1")


def _row(text, place_id):
    return next(l.split(",") for l in text.splitlines() if l.startswith(("2000,09,", "2012,09,", "2022,09,")) and l.split(",")[2] == place_id)


def test_gazetteer_maps_town_codes_to_planning_regions():
    gaz = _gaz()
    assert gaz["01080"] == "09110"  # Andover, Capitol
    assert gaz["02060"] == "09110"  # Avon, Capitol
    assert gaz["57320"] == "09130"  # Old Saybrook
    assert gaz["34250"] == "09180"  # Groton
    assert gaz["43370"] == "09160"  # Litchfield
    assert "00000" not in gaz  # "County subdivisions not defined" water rows


def test_place_ids_read_from_a_2007_or_later_file():
    ids = ctregions.place_ids(_text("bps_places_2012_sample.txt"))
    assert ids["001000"] == "01080"
    assert ids["261000"] == "34250"  # Groton Long Point borough sits in Groton town
    assert "023000" not in ids  # not Connecticut
    assert all(len(v) == 5 for v in ids.values())


def test_places_2022_use_their_own_town_code_and_sum_boroughs_into_towns():
    text = _text("bps_places_2022_sample.txt")
    out, skipped = ctregions.parse_places(text, 2022, _gaz(), {})
    capitol = sum(int(_row(text, i)[18]) for i in ("001000", "013000"))
    assert out["09110"]["sf"] == capitol
    # Groton city, Groton Long Point borough and Groton town are one town, region 180
    groton = sum(int(_row(text, i)[18]) for i in ("257000", "261000", "265000"))
    stonington = int(_row(text, "605000")[18])
    assert out["09180"]["sf"] == groton + stonington
    assert skipped == []


def test_places_2000_find_the_town_through_the_place_id():
    ids = ctregions.place_ids(_text("bps_places_2012_sample.txt"))
    text = _text("bps_places_2000_sample.txt")
    out, skipped = ctregions.parse_places(text, 2000, _gaz(), ids)
    # 2000 layout: name in column 13, units in 15, 18, 21, 24
    row = _row(text, "001000")
    avon = _row(text, "013000")
    assert out["09110"]["sf"] == int(row[15]) + int(avon[15])
    assert set(out["09110"]) == {"sf", "u2", "u34", "u5"}
    fen = _row(text, "229000")
    oldsb = _row(text, "473000")
    assert out["09130"]["u5"] == int(fen[24]) + int(oldsb[24])
    assert "Bantam borough" in skipped  # no town code, no permits, skipped and reported
    assert "09100" not in out and all(k.startswith("09") for k in out)


def test_places_ignore_other_states():
    ids = ctregions.place_ids(_text("bps_places_2012_sample.txt"))
    out, _ = ctregions.parse_places(_text("bps_places_2000_sample.txt"), 2000, _gaz(), ids)
    assert all(k.startswith("09") for k in out)


def test_unmapped_place_with_permits_is_an_error_not_a_guess():
    text = _text("bps_places_2000_sample.txt")
    bantam = next(l for l in text.splitlines() if ",017000," in l)
    cols = bantam.split(",")
    cols[15] = "5"  # give it one-unit permits
    text = text.replace(bantam, ",".join(cols))
    ids = ctregions.place_ids(_text("bps_places_2012_sample.txt"))
    with pytest.raises(ctregions.UnmappedPlace, match="Bantam"):
        ctregions.parse_places(text, 2000, _gaz(), ids)


def test_read_permits_fetches_three_files(monkeypatch):
    seen = []
    files = {
        "ct/gaz_cousubs_09.txt": (FIX / "ct_gazetteer_sample.txt").read_bytes(),
        "bps/ne2007a.txt": (FIX / "bps_places_2012_sample.txt").read_bytes(),
        "bps/ne2000a.txt": (FIX / "bps_places_2000_sample.txt").read_bytes(),
    }

    def fake_fetch(url, cache_key=None, **kw):
        seen.append(cache_key)
        return files[cache_key]

    monkeypatch.setattr(http, "fetch", fake_fetch)
    out = ctregions.read_permits(2000)
    assert "09110" in out
    assert set(seen) == set(files)
