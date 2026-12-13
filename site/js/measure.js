// The measure: homes permitted against homes needed, for a five-year window.
//
// Mirrors pipeline/bg/measure.py. Both are tested against
// shared/measure-cases.json, so a change to one formula must change both.
//
// For a window ending in year Y:
//   p    homes permitted in permit years Y-4 to Y
//   n    homes needed, the growth in households: population July 1 of Y
//        divided by the average household size for Y, minus population July 1
//        of Y-5 divided by the average household size for Y-5, rounded once,
//        at the end, half away from zero
//   gap  p - n
//   gap per 1,000    gap / population(Y) x 1,000
//   ratio            p / n, only when n is 100 or more
//   rate per 1,000   p / population(Y) x 1,000 (the second map view)
//
// null means not available. No function here returns NaN, Infinity or
// undefined. The site reads p, n and pop from windows.json; window() and
// aggregateMetro() exist so the browser code passes the same cases as the
// pipeline.

export const CLASS_LABELS = ["Well behind", "Behind", "About even", "Ahead", "Well ahead"];

// Small-number note: population under SMALL_POP, or |homes needed| under SMALL_NEED.
export const SMALL_POP = 10_000;
export const SMALL_NEED = 100;

function missing(x) {
  return x === null || x === undefined || Number.isNaN(x);
}

// Round to a whole number, half away from zero (2.5 to 3, -2.5 to -3).
export function roundHalfAway(x) {
  const r = Math.sign(x) * Math.floor(Math.abs(x) + 0.5);
  return r === 0 ? 0 : r;
}

// Homes needed: popEnd / sizeEnd - popStart / sizeStart, rounded once.
// Computed as change / sizeEnd + popStart x (1 / sizeEnd - 1 / sizeStart),
// the same number in the same order as pipeline/bg/measure.py. A flat
// household size makes the second term exactly zero.
export function needed(popEnd, sizeEnd, popStart, sizeStart) {
  return roundHalfAway((popEnd - popStart) / sizeEnd + popStart * (1 / sizeEnd - 1 / sizeStart));
}

// The five permit years of the window ending in `end`.
export function windowYears(end) {
  return [end - 4, end - 3, end - 2, end - 1, end];
}

function has(obj, year) {
  return obj != null && !missing(obj[year]);
}

// {p, n, pop} for one window from yearly inputs keyed by year.
// A window is not available if any input year is missing, including the
// household size for `end` or for `end` - 5.
export function window(permits, pop, hhSize, end) {
  const years = windowYears(end);
  const p = years.every((y) => has(permits, y)) ? years.reduce((s, y) => s + permits[y], 0) : null;
  const popEnd = has(pop, end) ? pop[end] : null;
  const popStart = has(pop, end - 5) ? pop[end - 5] : null;
  const sizeEnd = has(hhSize, end) ? hhSize[end] : null;
  const sizeStart = has(hhSize, end - 5) ? hhSize[end - 5] : null;
  const n =
    popEnd === null || popStart === null || !sizeEnd || !sizeStart
      ? null
      : needed(popEnd, sizeEnd, popStart, sizeStart);
  return { p, n, pop: popEnd };
}

export function gap(p, n) {
  return missing(p) || missing(n) ? null : p - n;
}

export function gapPer1k(p, n, pop) {
  const g = gap(p, n);
  if (g === null || missing(pop) || pop <= 0) return null;
  return (g / pop) * 1000;
}

// Homes permitted per home needed, only when homes needed is 100 or more.
export function ratio(p, n) {
  if (missing(p) || missing(n) || n < SMALL_NEED) return null;
  return p / n;
}

export function ratePer1k(p, pop) {
  if (missing(p) || missing(pop) || pop <= 0) return null;
  return (p / pop) * 1000;
}

// True when the small-number note applies.
export function isSmall(n, pop) {
  if (missing(n) || missing(pop)) return null;
  return pop < SMALL_POP || Math.abs(n) < SMALL_NEED;
}

// Gap class 0 to 4 (CLASS_LABELS) for a gap per 1,000.
// About even is the closed band [c2, c3]. Behind is [c1, c2), Ahead is
// (c3, c4]. Well behind is below c1, Well ahead above c4.
export function classOf(x, cuts) {
  if (missing(x)) return null;
  const [c1, c2, c3, c4] = cuts;
  if (x < c1) return 0;
  if (x < c2) return 1;
  if (x <= c3) return 2;
  if (x <= c4) return 3;
  return 4;
}

// Rate class 0 to 4 for permits per 1,000. Each class includes its lower break.
export function rateClassOf(x, breaks) {
  if (missing(x)) return null;
  return breaks.reduce((k, b) => (x >= b ? k + 1 : k), 0);
}

// Every figure the site derives from (p, n, pop).
export function derive(p, n, pop, cuts, breaks) {
  const g1k = gapPer1k(p, n, pop);
  const rate = ratePer1k(p, pop);
  return {
    gap: gap(p, n),
    gap_per_1k: g1k,
    ratio: ratio(p, n),
    class: classOf(g1k, cuts),
    rate_per_1k: rate,
    rate_class: rateClassOf(rate, breaks),
    small: isSmall(n, pop),
  };
}

// Where one place stands among others. `values` maps key to a number or null
// (an object or a Map). Rank 1 is the highest value (furthest ahead); ties
// share a rank. pct is the share of the other places with a lower value,
// 0 to 100, or null when the place is alone. Places with null are left out.
// Returns null when the place itself has no value.
export function rank(key, values) {
  const entries = values instanceof Map ? [...values.entries()] : Object.entries(values);
  const mine = values instanceof Map ? values.get(key) : values[key];
  if (missing(mine)) return null;
  let of = 0;
  let above = 0;
  let below = 0;
  for (const [, v] of entries) {
    if (missing(v)) continue;
    of += 1;
    if (v > mine) above += 1;
    else if (v < mine) below += 1;
  }
  return { rank: above + 1, of, pct: of > 1 ? (below / (of - 1)) * 100 : null };
}

function common(series) {
  if (!series.length) return [];
  return Object.keys(series[0]).filter((y) => series.every((s) => y in s));
}

// A metro's yearly inputs from its counties' inputs. Permits, population and
// households are summed. Household size is the household-weighted average of
// the county sizes, for each year on its own. window() uses the size for Y
// and for Y-5. A year is kept only where every county has it.
export function aggregateMetro(counties, data) {
  const rows = counties.map((c) => {
    if (!data[c]) throw new Error(`metro county ${c} has no inputs`);
    return data[c];
  });
  const out = {};
  for (const key of ["permits", "pop", "households"]) {
    const series = rows.map((r) => r[key] || {});
    out[key] = Object.fromEntries(common(series).map((y) => [y, series.reduce((s, d) => s + d[y], 0)]));
  }
  out.hh_size = {};
  const pairs = rows.map((r) => [r.hh_size || {}, r.households || {}]);
  for (const y of common(pairs.flat())) {
    const total = pairs.reduce((s, [, h]) => s + h[y], 0);
    if (total > 0) out.hh_size[y] = pairs.reduce((s, [sz, h]) => s + sz[y] * h[y], 0) / total;
  }
  return out;
}
