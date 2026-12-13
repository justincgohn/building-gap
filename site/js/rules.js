// Rule-written sentences: the national lede, the place headline, the rank
// sentence, and the finding titles of the place exhibits. Every number in a sentence comes from (p, n, pop) through
// measure.js, so a sentence and the figures beside it always agree.
//
// Rules for the national lede:
//   Totals of 1 million or more are written in millions, one decimal.
//   The gap is "about" a number rounded to two significant figures.
//   Gap per 1,000 has one decimal and no sign; "short" or "more than growth
//   called for" carries the direction. A rate that rounds to 0.0 is written
//   "under 0.1".
//   When the national gap per 1,000 falls in the About even class, a last
//   sentence says so, unless the gap is 100,000 homes or more.
//   A gap under 100 homes is exact and drops "about".
//   When homes needed is under 100 or missing, the lede gives homes permitted
//   only, with no comparison.
//
// Rules for a place (county or metro):
//   The headline direction comes from the gap class, not the sign alone:
//   Well behind and Behind say "fewer", Ahead and Well ahead say "more",
//   About even says "about as many", unless the gap is 100,000 homes or
//   more, where the sentence gives the count. Homes are rounded by
//   format.homes, which gives exact counts under 100.
//   A place whose homes needed is below zero (its households fell) gets a
//   shrinking sentence instead: it needed no new homes for its growth, and
//   it still permitted P homes. It says the population fell when it did.
//   A place whose population fell while homes needed stayed at zero or above
//   gets a second line: smaller households meant it still needed homes.
//   The rank sentence gives gap per 1,000 with one decimal and no sign, "more"
//   or "fewer" for the direction, and the percentile: "ahead of X%" when the
//   place is at or above the middle, else "behind Y%", where Y is the share
//   of places with a higher value. When places are left out of the rank for
//   the window, it names the count ranked among.

import * as format from "./format.js";
import { gap, gapPer1k, classOf, ratio, SMALL_NEED } from "./measure.js";

const BEHIND_MAX = 1; // classes 0 and 1
const AHEAD_MIN = 3; // classes 3 and 4

const ABOUT_EVEN = 2;

// A gap this large is never called "about even" in words, whatever its class.
export const BIG_GAP = 100_000;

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
  const about = Math.abs(g) < 100 ? "" : "about ";
  if (g === 0) parts.push("Homes permitted matched what growth called for.");
  else if (g < 0) parts.push(`That is ${about}${aboutHomes(g)} short, or ${rate} homes per 1,000 residents.`);
  else parts.push(`That is ${about}${aboutHomes(g)} more than growth called for, or ${rate} homes per 1,000 residents.`);
  if (Array.isArray(cuts) && classOf(g1k, cuts) === ABOUT_EVEN && g !== 0 && Math.abs(g) < BIG_GAP) {
    parts.push("That is close enough to call about even.");
  }
  return parts.join(" ");
}

// The note for a window whose end year uses a carried-forward household size.
// acs is meta.data_through.acs, the last year with a real ACS household size.
// Empty when the end year has its own.
export function householdSizeNote({ end, acs }) {
  if (!isNum(end) || !isNum(acs) || end <= acs) return "";
  return `${end} uses the ${acs} household size. The ${end - 4} to ${end} Census survey is not out yet.`;
}

// ---------- Place detail ----------

// "Figures for X are not available for <window>." plus why, when known.
// `first` is the first end year with figures (places[key].unavailable_before),
// given only when it is a year the site shows.
export function notAvailable({ name, end, note, first }) {
  const parts = [`Figures for ${name} are not available for ${format.windowLabel(end)}.`];
  if (note) parts.push(note);
  else if (isNum(first) && first > end) parts.push(`They start with ${format.windowLabel(first)}.`);
  return parts.join(" ");
}

// "52,000 more homes", "1 fewer home".
function fewerMore(g, word) {
  const [count, noun] = format.homesWithNoun(Math.abs(g)).split(" ");
  return `${count} ${word} ${noun}`;
}

// The headline for one place and window. popStart (population on July 1 of
// end - 5) is optional; without it the sentence says nothing about population.
export function placeHeadline({ name, p, n, pop, end, cuts, popStart }) {
  const when = format.windowLabel(end);
  const g1k = gapPer1k(p, n, pop);
  if (!isNum(p) || !isNum(n) || g1k === null) return notAvailable({ name, end });

  if (n < 0) {
    const fell = isNum(popStart) && isNum(pop) && pop < popStart;
    const fellBy = format.homesExact(n) ? format.homes(Math.abs(n)) : `about ${format.homes(Math.abs(n))}`;
    const households = `its households fell by ${fellBy}`;
    const why = fell ? `its population fell, and ${households}` : households;
    const built = p > 0
      ? `It still permitted ${format.homesWithNoun(p)}, more than its growth called for.`
      : "It permitted no homes.";
    return `${name} needed no new homes for its growth in ${when}: ${why}. ${built}`;
  }

  const k = classOf(g1k, cuts);
  const g = p - n;
  const big = Math.abs(g) >= BIG_GAP;
  if (k <= BEHIND_MAX || (big && g < 0)) return `${name} permitted ${fewerMore(g, "fewer")} than its growth called for in ${when}.`;
  if (k >= AHEAD_MIN || (big && g > 0)) return `${name} permitted ${fewerMore(g, "more")} than its growth called for in ${when}.`;
  return `${name} permitted about as many homes as its growth called for in ${when}.`;
}

// The second line for a place whose population fell but whose households grew.
export function householdNote({ n, pop, popStart }) {
  if (!isNum(n) || !isNum(pop) || !isNum(popStart) || n < 0 || pop >= popStart) return "";
  return "Its population fell, but smaller households meant it still needed homes.";
}

const KIND_PLURAL = { county: "counties", metro: "metros" };

// "That is 21.0 more homes per 1,000 residents, ahead of 94% of U.S. counties."
// rank, of, pct come from measure.rank. total is how many places of the kind
// exist; when `of` is fewer, the count ranked among is named.
export function rankSentence({ gapPer1k: g1k, rank, of, pct, kind, total }) {
  if (!isNum(g1k) || !isNum(rank) || !isNum(of) || of < 1) return "";
  const shown = format.per1k(Math.abs(g1k));
  const amount = shown === "0.0"
    ? "That is under 0.1 homes per 1,000 residents either way"
    : `That is ${shown} ${g1k > 0 ? "more" : "fewer"} homes per 1,000 residents`;
  const plural = KIND_PLURAL[kind] || "places";
  const group = isNum(total) && of < total ? `the ${format.count(of)} U.S. ${plural} with data` : `U.S. ${plural}`;
  if (of === 1 || !isNum(pct)) return `${amount}. It is the only one of the U.S. ${plural} with data.`;
  if (pct >= 50) return `${amount}, ahead of ${format.percentile(pct)} of ${group}.`;
  const higher = ((rank - 1) / (of - 1)) * 100;
  return `${amount}, behind ${format.percentile(higher)} of ${group}.`;
}

// Title of the permits-against-need chart. rows: [{end, p, n}].
export function needTitle({ name, rows }) {
  const shown = rows.filter((r) => isNum(r.p) && isNum(r.n));
  const ahead = shown.filter((r) => r.p >= r.n).length;
  const m = shown.length;
  if (!m) return `Homes permitted and homes needed for ${name} are not available.`;
  if (ahead === m) return `${name} permitted more homes than its growth called for in every five-year window shown.`;
  if (ahead === 0) return `${name} permitted fewer homes than its growth called for in every five-year window shown.`;
  if (ahead * 2 >= m) return `${name} permitted more homes than its growth called for in ${ahead} of ${m} five-year windows.`;
  return `${name} permitted fewer homes than its growth called for in ${m - ahead} of ${m} five-year windows.`;
}

const TYPE_WORDS = {
  sf: { most: "were single-family", largest: "was single-family" },
  u24: { most: "were in buildings of 2 to 4 units", largest: "was in buildings of 2 to 4 units" },
  u5: { most: "were in buildings of 5 or more units", largest: "was in buildings of 5 or more units" },
};

// Title of the what-got-built chart: the largest building type in the
// window's permit years. sf, u24, u5 are the window's totals.
// from: the first permit year with figures, when later than end - 4.
export function builtTitle({ end, sf, u24, u5, from }) {
  const span = isNum(from) && from > end - 4 ? `${from} to ${end}` : format.windowSpan(end);
  const totals = { sf: sf || 0, u24: u24 || 0, u5: u5 || 0 };
  const all = totals.sf + totals.u24 + totals.u5;
  if (all <= 0) return `No homes were permitted in ${span}.`;
  const top = Object.keys(totals).reduce((a, b) => (totals[b] > totals[a] ? b : a));
  const share = (totals[top] / all) * 100;
  const pct = format.percentile(share);
  if (Math.round(share) > 50) return `Most homes permitted in ${span} ${TYPE_WORDS[top].most}: ${pct}.`;
  return `The largest share of homes permitted in ${span} ${TYPE_WORDS[top].largest}: ${pct}.`;
}

// An ordinal with thousands separators: nth(1447) is "1,447th".
function nth(n) {
  return format.count(n) + format.ordinal(n).replace(/^-?\d+/, "");
}

// The rank key figure: rankFigure({rank: 1447, of: 3142}) is "1,447th of 3,142".
export function rankFigure({ rank, of }) {
  return `${nth(rank)} of ${format.count(of)}`;
}

// Homes permitted per home needed, two decimals: "1.07". Null when homes
// needed is under 100 (measure.ratio's gate), where the ratio means little.
export function ratioFigure(p, n) {
  const r = ratio(p, n);
  return r == null ? null : r.toFixed(2);
}

// Title of the rank strip.
export function rankTitle({ name, rank, of, kind }) {
  const plural = KIND_PLURAL[kind] || "places";
  return `${name} ranks ${nth(rank)} of ${format.count(of)} ${plural} by gap per 1,000, counting from the furthest ahead.`;
}

// Title of a metro's county table. behind: counties with homes permitted
// under homes needed; of: counties with figures.
export function membersTitle({ behind, of }) {
  if (of === 1) {
    return behind
      ? "The metro's one county permitted fewer homes than its growth called for."
      : "The metro's one county permitted at least as many homes as its growth called for.";
  }
  const tail = "permitted fewer homes than their growth called for.";
  if (behind === 0) return `None of the ${of} counties in this metro ${tail}`;
  if (behind === of) return `All ${of} counties in this metro ${tail}`;
  return `${behind} of the ${of} counties in this metro ${tail}`;
}
