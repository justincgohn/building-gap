import json
import math
from pathlib import Path

import pytest

from bg import measure

CASES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "measure-cases.json").read_text())
CUTS = CASES["cuts"]
BREAKS = CASES["rate_breaks"]


def _years(d: dict) -> dict:
    return {int(y): v for y, v in d.items()}


def _inputs(raw: dict) -> dict:
    return {key: _years(value) for key, value in raw.items()}


def _case(name: str) -> dict:
    for case in CASES["windows"] + CASES["metros"]:
        if case["name"] == name:
            return case
    raise KeyError(name)


def _check(got: dict, expected: dict) -> None:
    assert set(got) == set(expected)
    for key, want in expected.items():
        if want is None or isinstance(want, bool):
            assert got[key] is want, key
        else:
            assert got[key] == pytest.approx(want, rel=1e-9, abs=1e-9), key


def _run_window(case: dict) -> dict:
    i = _inputs(case["inputs"])
    p, n, pop = measure.window(i["permits"], i["pop"], i["hh_size"], case["end"])
    return {"p": p, "n": n, "pop": pop, **measure.derive(p, n, pop, CUTS, BREAKS)}


def _run_metro(case: dict) -> dict:
    data = {fips: _inputs(raw) for fips, raw in case["counties"].items()}
    m = measure.aggregate_metro(sorted(data), data)
    p, n, pop = measure.window(m["permits"], m["pop"], m["hh_size"], case["end"])
    return {"p": p, "n": n, "pop": pop, **measure.derive(p, n, pop, CUTS, BREAKS)}


def test_growing_county():
    _check(_run_window(_case("growing_ahead")), _case("growing_ahead")["expected"])
    _check(_run_window(_case("growing_behind")), _case("growing_behind")["expected"])


def test_shrinking_county():
    got = _run_window(_case("shrinking"))
    _check(got, _case("shrinking")["expected"])
    assert got["n"] < 0 and got["gap"] == got["p"] + abs(got["n"])
    assert got["ratio"] is None


def test_flat_county():
    _check(_run_window(_case("flat")), _case("flat")["expected"])


def test_small_need_hides_ratio():
    _check(_run_window(_case("small_need")), _case("small_need")["expected"])
    _check(_run_window(_case("need_exactly_100")), _case("need_exactly_100")["expected"])
    assert measure.ratio(99, 99) is None
    assert measure.ratio(-5, -200) is None
    assert measure.ratio(None, 500) is None
    assert measure.ratio(500, None) is None
    assert measure.ratio(250, 100) == 2.5


def test_metro_uses_weighted_household_size():
    case = _case("two_county_metro")
    data = {fips: _inputs(raw) for fips, raw in case["counties"].items()}
    m = measure.aggregate_metro(["A", "B"], data)
    for y in (2019, 2024):
        assert m["hh_size"][y] == pytest.approx(case["expected_inputs"]["hh_size"][str(y)], rel=1e-12)
        assert m["households"][y] == case["expected_inputs"]["households"][str(y)]
    assert m["permits"] == {y: 1400 for y in range(2020, 2025)}
    assert m["pop"] == {2019: 150000, 2024: 170000}
    _check(_run_metro(case), case["expected"])


def test_metro_weights_each_end_year_by_its_own_households():
    case = _case("metro_weighting_both_ends")
    data = {fips: _inputs(raw) for fips, raw in case["counties"].items()}
    m = measure.aggregate_metro(["A", "B"], data)
    for y in (2019, 2024):
        assert m["hh_size"][y] == pytest.approx(case["expected_inputs"]["hh_size"][str(y)], rel=1e-12)
        assert m["households"][y] == case["expected_inputs"]["households"][str(y)]
    got = _run_metro(case)
    _check(got, case["expected"])
    # Not a sum of county needs.
    county_n = sum(measure.window(d["permits"], d["pop"], d["hh_size"], 2024)[1] for d in data.values())
    assert county_n != got["n"]


def test_metro_needs_every_county():
    case = _case("metro_with_unavailable_county")
    _check(_run_metro(case), case["expected"])


def test_unavailable_window():
    for name in ("unavailable_population", "unavailable_permits", "unavailable_household_size",
                 "unavailable_household_size_start"):
        _check(_run_window(_case(name)), _case(name)["expected"])


def test_window_years_are_y_minus_4_to_y():
    permits = {y: 10 ** (y - 2018) for y in range(2018, 2026)}  # each year a distinct power of ten
    pop = {y: 1000 * y for y in range(2015, 2026)}
    size = {y: 1.0 for y in range(2015, 2026)}
    p, n, pop_end = measure.window(permits, pop, size, 2024)
    assert p == sum(10 ** (y - 2018) for y in range(2020, 2025))  # 2020 to 2024, not 2019 or 2025
    assert n == 1000 * 2024 - 1000 * 2019  # July 2019 to July 2024
    assert pop_end == 1000 * 2024
    assert measure.window_years(2024) == (2020, 2021, 2022, 2023, 2024)


def test_window_uses_household_size_at_both_ends():
    # 1,000 / 2.0 - 400 / 4.0 = 500 - 100 = 400. Sizes for 2018 and 2020 are ignored.
    sizes = {2018: 9.0, 2019: 4.0, 2020: 9.0, 2024: 2.0}
    p, n, _ = measure.window({y: 0 for y in range(2020, 2025)}, {2019: 400, 2024: 1000}, sizes, 2024)
    assert n == 400


def test_window_without_household_size_at_start_is_not_available():
    p, n, pop = measure.window({y: 1 for y in range(2020, 2025)}, {2019: 400, 2024: 1000}, {2024: 2.0}, 2024)
    assert (p, n, pop) == (5, None, 1000)


def test_household_growth_cases():
    for name in ("flat_household_size_matches_population_formula", "shrinking_household_size_flat_population"):
        _check(_run_window(_case(name)), _case(name)["expected"])
    got = _run_window(_case("shrinking_household_size_flat_population"))
    assert got["n"] > 0  # flat population, smaller households: homes are still needed


def test_flat_household_size_gives_the_population_only_answer():
    # With the same size at both ends the new n equals the old
    # round_half_away(population change / size), exactly.
    def old(change, size):
        x = change / size
        return int(math.copysign(math.floor(abs(x) + 0.5), x))

    sizes = [1.5, 2.0, 2.37, 2.4, 2.5, 2.53, 2.6123456, 3.0, 3.7]
    starts = [0, 1, 999, 8000, 61000, 1234567, 9876543, 340110988]
    changes = [-250001, -7, -5, -1, 0, 1, 5, 6, 7, 199, 250, 2500, 123457, 9000001]
    checked = 0
    for size in sizes:
        for start in starts:
            for change in changes:
                end = start + change
                hh = {2019: size, 2024: size}
                _, n, _ = measure.window({y: 0 for y in range(2020, 2025)}, {2019: start, 2024: end}, hh, 2024)
                assert n == old(change, size), (size, start, change)
                assert measure.needed(end, size, start, size) == old(change, size)
                checked += 1
    assert checked == len(sizes) * len(starts) * len(changes)


def test_needed_rounds_once_half_away_from_zero():
    for case in CASES["needed_rounding"]:
        got = measure.needed(case["pop_end"], case["size_end"], case["pop_start"], case["size_start"])
        assert got == case["n"], case


def test_classify_boundaries():
    for value, want in CASES["classify"]:
        assert measure.classify(value, CUTS) == want, value
    assert measure.CLASS_LABELS == CASES["class_labels"]


def test_rate_classify_boundaries():
    for value, want in CASES["rate_classify"]:
        assert measure.rate_class(value, BREAKS) == want, value


def test_gap_per_1k_needs_positive_population():
    assert measure.gap_per_1k(10, 5, 0) is None
    assert measure.gap_per_1k(10, None, 1000) is None
    assert measure.gap_per_1k(10, 5, 1000) == 5.0


def test_place_inputs_counts_missing_permit_row_as_zero():
    bps = {2020: {"01001": {"sf": 5, "u2": 1, "u34": 2, "u5": 10}}, 2021: {"01003": {"sf": 1, "u2": 0, "u34": 0, "u5": 0}}}
    pop = {"01001": {2020: 100, 2021: 101}}
    hh = {"01001": {2020: (2.5, 40), 2021: (2.5, 41)}}
    got = measure.place_inputs("01001", bps, pop, hh)
    assert got["permits"] == {2020: 18, 2021: 0}
    assert got["pop"] == {2020: 100, 2021: 101}
    assert got["hh_size"] == {2020: 2.5, 2021: 2.5}
    assert got["households"] == {2020: 40, 2021: 41}


def test_place_inputs_leaves_years_before_first_year_absent():
    # Broomfield CO is on 2023 lines from 2003; its 2001 and 2002 permits sit in the parents.
    bps = {y: {} for y in range(2001, 2005)}
    got = measure.place_inputs("08014", bps, {}, {})
    assert sorted(got["permits"]) == [2003, 2004]
    assert got["pop"] == {} and got["hh_size"] == {}


def test_class_cuts_are_symmetric_whole_numbers():
    # 200 values spread evenly from -100 to 99: the 15th and 85th percentiles are about -70 and 70.
    values = [float(v) for v in range(-100, 100)]
    cuts = measure.class_cuts(values)
    assert len(cuts) == 4
    assert all(float(c).is_integer() for c in cuts)
    assert cuts[0] == -cuts[3] and cuts[1] == -cuts[2]
    assert cuts[0] < cuts[1] < 0 < cuts[2] < cuts[3]


def test_class_cuts_put_about_30_percent_in_the_well_classes_combined():
    values = [float(v) for v in range(-100, 100)]
    cuts = measure.class_cuts(values)
    outer = sum(1 for v in values if v < cuts[0] or v > cuts[3]) / len(values)
    assert 0.25 <= outer <= 0.35


def test_class_cuts_ignore_missing_values():
    values = [float(v) for v in range(-100, 100)]
    assert measure.class_cuts(values + [None, None]) == measure.class_cuts(values)


def test_rate_breaks_are_ascending_whole_numbers():
    values = [float(v) for v in range(0, 100)] + [None]
    breaks = measure.rate_breaks(values)
    assert len(breaks) == 4
    assert all(float(b).is_integer() for b in breaks)
    assert breaks == sorted(set(breaks))
    assert breaks[0] > 0


def test_class_cuts_skewed_distribution_keeps_outer_above_inner():
    # Every |gap| is 12, so the 20th and 70th percentiles are both 12. The
    # outer cut rounds to 10, which is not above the inner cut, so it moves up
    # to the next multiple of 5.
    values = [12.0] * 50 + [-12.0] * 50
    assert measure.class_cuts(values) == [-15, -12, 12, 15]


def test_rate_breaks_with_heavy_ties_stay_strictly_ascending():
    # 80 places with no permits: the first three quintiles are all 0.
    values = [0.0] * 80 + [float(v) for v in range(1, 21)]
    assert measure.rate_breaks(values) == [1, 2, 3, 4]


def test_aggregate_metro_names_a_county_with_no_inputs():
    data = {"48453": {"permits": {2024: 1}, "pop": {2024: 1}, "hh_size": {2024: 2.0}, "households": {2024: 1}}}
    with pytest.raises(ValueError, match="48491"):
        measure.aggregate_metro(["48453", "48491"], data)


def test_aggregate_metro_partial_sums_what_each_county_has():
    # The nation: a year counts every county that has it.
    data = {
        "A": {"permits": {2003: 10, 2004: 10}, "pop": {2003: 100, 2004: 110},
              "hh_size": {2004: 2.0}, "households": {2004: 50}},
        "B": {"permits": {2004: 5}, "pop": {2004: 40}, "hh_size": {2004: 4.0}, "households": {2004: 10}},
        "rest": {"permits": {2003: 1}, "pop": {2003: 7}},
    }
    m = measure.aggregate_metro(["A", "B", "rest"], data, require_all=False)
    assert m["permits"] == {2003: 11, 2004: 15}
    assert m["pop"] == {2003: 107, 2004: 150}
    assert m["households"] == {2004: 60}
    assert m["hh_size"][2004] == pytest.approx((2.0 * 50 + 4.0 * 10) / 60)


def test_measure_cases_about_states_rounding_and_boundaries():
    about = CASES["about"]
    assert "half away from zero" in about
    assert "About even" in about and "lower break" in about
