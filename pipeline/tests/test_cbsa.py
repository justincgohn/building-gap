import io

import openpyxl

from bg import cbsa, http

HEADER = ["CBSA Code", "Metropolitan Division Code", "CSA Code", "CBSA Title",
          "Metropolitan/Micropolitan Statistical Area", "Metropolitan Division Title", "CSA Title",
          "County/County Equivalent", "State Name", "FIPS State Code", "FIPS County Code",
          "Central/Outlying County"]
MSA = "Metropolitan Statistical Area"
MICRO = "Micropolitan Statistical Area"


def _book():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Table with row headers in column A and column headers in row 3"])
    ws.append(["List 1. CORE BASED STATISTICAL AREAS, JULY 2023"])
    ws.append(HEADER)
    rows = [
        ("12420", None, None, "Austin-Round Rock-San Marcos, TX", MSA, None, None, "Travis County", "Texas", "48", "453", "Central"),
        ("12420", None, None, "Austin-Round Rock-San Marcos, TX", MSA, None, None, "Hays County", "Texas", "48", "209", "Central"),
        ("10100", None, None, "Aberdeen, SD", MICRO, None, None, "Brown County", "South Dakota", "46", "013", "Central"),
        ("35620", "35614", "408", "New York-Newark-Jersey City, NY-NJ", MSA, "NY division", "NY CSA", "Kings County", "New York", "36", "047", "Central"),
        ("35620", "35084", "408", "New York-Newark-Jersey City, NY-NJ", MSA, "Newark division", "NY CSA", "Essex County", "New Jersey", "34", "013", "Central"),
        ("41980", None, None, "San Juan-Bayamon-Caguas, PR", MSA, None, None, "San Juan Municipio", "Puerto Rico", "72", "127", "Central"),
        ("14860", None, None, "Bridgeport-Stamford-Danbury, CT", MSA, None, None, "Greater Bridgeport Planning Region", "Connecticut", "09", "120", "Central"),
        (None,) * 12,
        ("Note: OMB 2020 Standards ...",) + (None,) * 11,
    ]
    for r in rows:
        ws.append(list(r))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_cbsa_metro_only():
    out = cbsa.parse(_book())
    assert "10100" not in out  # micropolitan
    assert set(out) == {"12420", "35620", "14860"}  # Puerto Rico dropped


def test_cbsa_counties_and_names():
    out = cbsa.parse(_book())
    assert out["12420"]["name"] == "Austin-Round Rock-San Marcos, TX"
    assert out["12420"]["counties"] == ["48209", "48453"]
    assert out["12420"]["short"] == ["Austin", "Round Rock", "San Marcos"]


def test_cbsa_divisions_do_not_split_a_metro():
    out = cbsa.parse(_book())
    assert out["35620"]["counties"] == ["34013", "36047"]
    assert out["35620"]["short"] == ["New York", "Newark", "Jersey City"]


def test_cbsa_connecticut_regions_kept():
    assert cbsa.parse(_book())["14860"]["counties"] == ["09120"]


def test_read_2023_uses_cache_key(monkeypatch):
    seen = {}

    def fake_fetch(url, cache_key=None, **kw):
        seen["key"] = cache_key
        return _book()

    monkeypatch.setattr(http, "fetch", fake_fetch)
    assert "12420" in cbsa.read_2023()
    assert seen["key"] == "cbsa/list1_2023.xlsx"
