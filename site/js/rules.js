// Rule-written sentences. Task 8: the national lede. Task 9 adds the place
// headline. Every number in a sentence comes from (p, n, pop) through
// measure.js, so a sentence and the figures beside it always agree.
//
// Rules for the national lede:
//   Totals of 1 million or more are written in millions, one decimal.
//   The gap is "about" a number rounded to two significant figures.
//   Gap per 1,000 has one decimal and no sign; "short" or "more than growth
//   called for" carries the direction. A rate that rounds to 0.0 is written
//   "under 0.1".
//   When the national gap per 1,000 falls in the About even class, a last
//   sentence says so.
//   When homes needed is under 100 or missing, the lede gives homes permitted
//   only, with no comparison.

import * as format from "./format.js";
import { gap, gapPer1k, classOf, SMALL_NEED } from "./measure.js";

const ABOUT_EVEN = 2;

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

const ONE_DECIMAL = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

// A total for the lede: "7.9 million" at 1 million and up, else format.homes.
export function millionsOrHomes(x) {
  const size = Math.abs(x);
  if (size >= 1_000_000) return `${ONE_DECIMAL.format(size / 1_000_000)} million`;
  return format.homes(size);
}

// The size of a gap, two significant figures, no sign: 660,604 is "660,000".
// A rounded size of 1 million or more is written in millions.
export function aboutHomes(x) {
  const size = Math.abs(x);
  if (size < 100) return WHOLE.format(Math.round(size));
  const step = 10 ** (Math.floor(Math.log10(size)) - 1);
  const rounded = Math.round(size / step) * step;
  return rounded >= 1_000_000 ? `${ONE_DECIMAL.format(rounded / 1_000_000)} million` : WHOLE.format(rounded);
}

// The national lede for one window. cuts are meta.classes.gap.
export function nationalLede({ p, n, pop, end, cuts }) {
  const when = format.windowLabel(end);
  if (!isNum(p)) return `Figures for ${when} are not available.`;
  const first = `In ${when} the U.S. permitted ${millionsOrHomes(p)} homes.`;
  const g = gap(p, n);
  const g1k = gapPer1k(p, n, pop);
  if (!isNum(n) || n < SMALL_NEED || g === null || g1k === null) return first;

  const parts = [first, `Household growth called for ${millionsOrHomes(n)}.`];
  const shown = format.per1k(Math.abs(g1k));
  const rate = shown === "0.0" ? "under 0.1" : shown;
  if (g === 0) parts.push("Homes permitted matched what growth called for.");
  else if (g < 0) parts.push(`That is about ${aboutHomes(g)} short, or ${rate} homes per 1,000 residents.`);
  else parts.push(`That is about ${aboutHomes(g)} more than growth called for, or ${rate} homes per 1,000 residents.`);
  if (Array.isArray(cuts) && classOf(g1k, cuts) === ABOUT_EVEN && g !== 0) {
    parts.push("That is close enough to call about even.");
  }
  return parts.join(" ");
}
