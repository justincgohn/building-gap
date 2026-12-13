"""The measure: homes permitted against homes needed, for a five-year window.

For a window ending in year Y (decision 0001, decision 0002):
  p    homes permitted in permit years Y-4 to Y
  n    homes needed, the growth in households: population July 1 of Y
       divided by the average household size for Y, minus population July 1
       of Y-5 divided by the average household size for Y-5, rounded once,
       at the end, half away from zero
  gap  p - n
  gap per 1,000      gap / population(Y) x 1,000
  ratio              p / n, only when n is 100 or more
  rate per 1,000     p / population(Y) x 1,000 (the second map view)

None means not available. A window is not available if any input year is
missing, including the household size for Y or for Y-5. The browser's
site/js/measure.js uses the same formulas, and both are tested against
shared/measure-cases.json.

Missing input years. A county with no row in a permit file it should be in
counts as zero permits that year (place_inputs). A permit year before the
place is on 2023 lines (geography.first_year) is left out, so the windows
that need it are not available.
"""

from __future__ import annotations

import math
from typing import Iterable

from bg import config, geography

CLASS_LABELS = ["Well behind", "Behind", "About even", "Ahead", "Well ahead"]

# Fixed class cut points in gap per 1,000 and rate-view breaks in five-year
# permits per 1,000. class_cuts() and rate_breaks() gave these from the 2024
# window's 3,142 available counties on 2026-12-13 (decision 0001). The gap
# cuts were set again the same day when homes needed changed to household
# growth. The rate breaks use permits only and did not change.
GAP_CUTS = [-25, -5, 5, 25]
RATE_BREAKS = [2, 7, 14, 25]

Year = int


def window_years(end: int) -> tuple[int, ...]:
    """The five permit years of the window ending in `end`."""
    return tuple(range(end - 4, end + 1))


def round_half_away(x: float) -> int:
    """Round to a whole number, half away from zero (2.5 to 3, -2.5 to -3)."""
    return int(math.copysign(math.floor(abs(x) + 0.5), x))


def needed(pop_end: float, size_end: float, pop_start: float, size_start: float) -> int:
    """Homes needed: pop_end / size_end - pop_start / size_start, rounded once.

    Computed as change / size_end + pop_start x (1 / size_end - 1 / size_start).
    That is the same number. Written this way, a flat household size makes the
    second term exactly zero, so the result is exactly the population-only
    round_half_away(change / size). site/js/measure.js uses the same order of
    operations so both give the same float.
    """
    x = (pop_end - pop_start) / size_end + pop_start * (1 / size_end - 1 / size_start)
    return round_half_away(x)


def window(
    permits: dict[Year, int],
    pop: dict[Year, int],
    hh_size: dict[Year, float],
    end: int,
) -> tuple[int | None, int | None, int | None]:
    """(homes permitted, homes needed, population at end) for one window.

    Reads population and household size for `end` and for `end` - 5. Homes
    needed is None when any of those four is missing.
    """
    years = window_years(end)
    p = sum(permits[y] for y in years) if all(y in permits for y in years) else None
    pop_end = pop.get(end)
    pop_start = pop.get(end - 5)
    size_end = hh_size.get(end)
    size_start = hh_size.get(end - 5)
    if pop_end is None or pop_start is None or not size_end or not size_start:
        n = None
    else:
        n = needed(pop_end, size_end, pop_start, size_start)
    return p, n, pop_end


def gap(p: int | None, n: int | None) -> int | None:
    return None if p is None or n is None else p - n


def gap_per_1k(p: int | None, n: int | None, pop: int | None) -> float | None:
    g = gap(p, n)
    if g is None or not pop or pop <= 0:
        return None
    return g / pop * 1000


def ratio(p: int | None, n: int | None) -> float | None:
    """Homes permitted per home needed, only when homes needed is 100 or more."""
    if p is None or n is None or n < config.SMALL_NEED:
        return None
    return p / n


def rate_per_1k(p: int | None, pop: int | None) -> float | None:
    if p is None or not pop or pop <= 0:
        return None
    return p / pop * 1000


def is_small(n: int | None, pop: int | None) -> bool | None:
    """True when the small-number note applies."""
    if n is None or pop is None:
        return None
    return pop < config.SMALL_POP or abs(n) < config.SMALL_NEED


def classify(value: float | None, cuts: list[float]) -> int | None:
    """Class index 0 to 4 (CLASS_LABELS) for a gap per 1,000.

    Symmetric: About even is the closed band [c2, c3]. Behind is [c1, c2) and
    Ahead is (c3, c4]. Well behind is below c1 and Well ahead above c4.
    """
    if value is None:
        return None
    c1, c2, c3, c4 = cuts
    if value < c1:
        return 0
    if value < c2:
        return 1
    if value <= c3:
        return 2
    if value <= c4:
        return 3
    return 4


def rate_class(value: float | None, breaks: list[float]) -> int | None:
    """Class index 0 to 4 for a rate per 1,000. Each class includes its lower break."""
    if value is None:
        return None
    return sum(1 for b in breaks if value >= b)


def derive(p, n, pop, cuts: list[float] = GAP_CUTS, breaks: list[float] = RATE_BREAKS) -> dict:
    """Every figure the site derives from (p, n, pop)."""
    g1k = gap_per_1k(p, n, pop)
    rate = rate_per_1k(p, pop)
    return {
        "gap": gap(p, n),
        "gap_per_1k": g1k,
        "ratio": ratio(p, n),
        "class": classify(g1k, cuts),
        "rate_per_1k": rate,
        "rate_class": rate_class(rate, breaks),
        "small": is_small(n, pop),
    }


def place_inputs(
    fips: str,
    bps: dict[Year, dict[str, dict[str, int]]],
    pop: dict[str, dict[Year, int]],
    hh: dict[str, dict[Year, tuple[float, int]]],
) -> dict[str, dict[Year, float]]:
    """One 2023 place's yearly inputs from the readers' output.

    `bps`: year -> FIPS -> units by type (bps.read_year for each year).
    `pop`: popest.read_all(). `hh`: households.read_all().
    A permit year on or after geography.first_year with no row counts as zero.
    Household size and households are kept for every year the reader gives,
    so window() finds both Y and Y-5.
    """
    start = geography.first_year(fips)
    permits = {y: sum(rows[fips].values()) if fips in rows else 0 for y, rows in bps.items() if y >= start}
    by_year = hh.get(fips, {})
    return {
        "permits": permits,
        "pop": dict(pop.get(fips, {})),
        "hh_size": {y: v[0] for y, v in by_year.items()},
        "households": {y: v[1] for y, v in by_year.items()},
    }


def _common(dicts: list[dict]) -> set:
    keys = set(dicts[0]) if dicts else set()
    for d in dicts[1:]:
        keys &= set(d)
    return keys


def aggregate_metro(
    counties: list[str], data: dict[str, dict], require_all: bool = True
) -> dict[str, dict[Year, float]]:
    """A metro's yearly inputs from its counties' place_inputs.

    Permits, population and households are summed. Household size is the
    household-weighted average of the county sizes, worked out for each year
    on its own with that year's households. window() then uses the size for
    Y and the size for Y-5, so a metro's homes needed is
    pop(Y) / size(Y) - pop(Y-5) / size(Y-5), not a sum of county needs.
    A year is kept only where every county has it, so one county that is not
    available makes the metro not available for that year.

    With require_all=False a year sums whichever entries have it. The build
    uses this for the nation, whose total must never drop a year because one
    county is not on 2023 lines.
    """
    missing = [c for c in counties if c not in data]
    if missing:
        raise ValueError(f"metro county {missing[0]} has no inputs")
    rows = [data[c] for c in counties]
    pick = _common if require_all else _any
    out: dict[str, dict[Year, float]] = {}
    for key in ("permits", "pop", "households"):
        series = [r.get(key, {}) for r in rows]
        out[key] = {y: sum(s[y] for s in series if y in s) for y in sorted(pick(series))}
    out["hh_size"] = {}
    pairs = [(r.get("hh_size", {}), r.get("households", {})) for r in rows]
    years = _common([d for pair in pairs for d in pair]) if require_all else _any([s for s, _ in pairs])
    for y in sorted(years):
        have = [(s[y], h[y]) for s, h in pairs if y in s and y in h]
        total = sum(h for _, h in have)
        if total > 0:
            out["hh_size"][y] = sum(s * h for s, h in have) / total
    if not require_all:
        out["households"] = {y: sum(h[y] for s, h in pairs if y in s and y in h)
                             for y in out["hh_size"]}
    return out


def _any(dicts: list[dict]) -> set:
    keys: set = set()
    for d in dicts:
        keys |= set(d)
    return keys


def _clean(values: Iterable[float | None]) -> list[float]:
    return sorted(v for v in values if v is not None)


def _quantile(sorted_values: list[float], q: float) -> float:
    """Linear interpolation between closest ranks (the usual type 7)."""
    if not sorted_values:
        raise ValueError("no values")
    pos = (len(sorted_values) - 1) * q
    lo = math.floor(pos)
    hi = min(lo + 1, len(sorted_values) - 1)
    return sorted_values[lo] + (sorted_values[hi] - sorted_values[lo]) * (pos - lo)


def _round_half_up(x: float) -> int:
    return math.floor(x + 0.5)


def class_cuts(values: Iterable[float | None]) -> list[int]:
    """Four symmetric whole-number cut points in gap per 1,000 (decision 0001).

    Built on the size of the gap, ignoring its sign, because the cuts must be
    symmetric and more counties fall in Ahead and Well ahead than in Behind and
    Well behind (43.1% against 35.1% for the window ending 2024).
      inner = 20th percentile of |gap|, to the nearest whole number
      outer = 70th percentile of |gap|, to the nearest 5 (and above inner)
    So about a fifth of places are About even and about 30% are in the two
    Well classes taken together.
    """
    sizes = sorted(abs(v) for v in _clean(values))
    inner = max(1, _round_half_up(_quantile(sizes, 0.20)))
    outer = 5 * _round_half_up(_quantile(sizes, 0.70) / 5)
    if outer <= inner:
        outer = 5 * (inner // 5 + 1)
    return [-outer, -inner, inner, outer]


def rate_breaks(values: Iterable[float | None]) -> list[int]:
    """Four ascending whole-number breaks in permits per 1,000 (decision 0001).

    The quintiles of the distribution, each to the nearest whole number, at
    least 1 and each above the one before.
    """
    s = _clean(values)
    out: list[int] = []
    for q in (0.2, 0.4, 0.6, 0.8):
        b = max(1, _round_half_up(_quantile(s, q)))
        if out and b <= out[-1]:
            b = out[-1] + 1
        out.append(b)
    return out
