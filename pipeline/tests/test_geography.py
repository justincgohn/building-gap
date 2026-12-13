from bg import geography


def test_plain_county_maps_to_itself():
    assert geography.to_2023("48453", 2015) == "48453"


def test_geography_bedford_city_merges():
    # Bedford city VA became part of Bedford County in 2013. Added for all years.
    assert geography.to_2023("51515", 2000) == "51019"
    assert geography.to_2023("51515", 2012) == "51019"
    assert geography.to_2023("51019", 2012) == "51019"


def test_clifton_forge_merges_into_alleghany():
    assert geography.to_2023("51560", 2000) == "51005"
    assert geography.to_2023("51560", 2001) == "51005"


def test_geography_shannon_renamed_oglala_lakota():
    assert geography.to_2023("46113", 2005) == "46102"
    assert geography.to_2023("46102", 2020) == "46102"


def test_wade_hampton_renamed_kusilvak():
    assert geography.to_2023("02270", 2014) == "02158"
    assert geography.to_2023("02158", 2018) == "02158"


def test_geography_connecticut_planning_regions():
    old = ["09001", "09003", "09005", "09007", "09009", "09011", "09013", "09015"]
    for fips in old:
        assert geography.to_2023(fips, 2010) is None
        assert geography.to_2023(fips, 2022) is None
    for fips in ("09110", "09120", "09130", "09140", "09150", "09160", "09170", "09180", "09190"):
        assert geography.to_2023(fips, 2024) == fips
        assert geography.first_year(fips) == 2000  # rebuilt from towns


def test_old_alaska_areas_cannot_be_allocated():
    for fips in ("02201", "02232", "02261", "02280"):
        assert geography.to_2023(fips, 2005) is None


def test_unallocated_rows_and_non_state_codes_dropped():
    assert geography.to_2023("02000", 2010) is None  # Alaska Balance of State
    assert geography.to_2023("23000", 2010) is None  # Maine Unorganized Territory
    assert geography.to_2023("09000", 2010) is None  # a state total
    assert geography.to_2023("43001", 2000) is None  # Puerto Rico, odd code in the 2000 file
    assert geography.to_2023("52003", 2000) is None  # Virgin Islands
    assert geography.to_2023("72001", 2020) is None  # Puerto Rico municipio


def test_first_year_for_split_counties():
    assert geography.first_year("08014") == 2003  # Broomfield
    for parent in ("08001", "08013", "08059", "08123"):
        assert geography.first_year(parent) == 2003
    assert geography.first_year("02198") == 2014  # Prince of Wales-Hyder
    assert geography.first_year("02063") == 2023  # Chugach
    assert geography.first_year("48453") == 2000


def test_first_end_year_needs_five_permit_years():
    assert geography.first_end_year("48453") == 2005
    assert geography.first_end_year("08014") == 2007
    assert geography.first_end_year("09110") == 2005  # rebuilt from towns


def test_cases_have_required_fields():
    assert geography.CASES
    for case in geography.CASES:
        assert set(case) >= {"old", "new", "from_year", "kind", "note"}
        assert case["kind"] in {"merge", "split", "rename", "replace"}
        assert case["note"]


def test_connecticut_regions_start_in_the_normal_first_window():
    for fips in ("09110", "09190"):
        assert geography.first_end_year(fips) == 2005


def test_unplaced_lists_old_areas_split_without_successor():
    # Old Alaska areas the permit and population files report on old lines.
    assert geography.UNPLACED == frozenset({"02201", "02232", "02280", "02261"})
    # Broomfield's parents persist, Connecticut counties are rebuilt from towns.
    assert "08013" not in geography.UNPLACED
    assert not set(geography.CT_COUNTIES) & geography.UNPLACED


def test_state_abbreviations_cover_every_state():
    assert set(geography.STATE_ABBR) == set(geography.STATES)
    assert geography.STATE_ABBR["48"] == "TX" and geography.STATE_ABBR["11"] == "DC"
