import { test } from "node:test";
import assert from "node:assert/strict";
import { homesTick, printWidth } from "../js/charts/common.js";
import { needRows, gapSegments, CRASH } from "../js/charts/need.js";
import { builtRows, windowTotals, stackOf } from "../js/charts/built.js";
import { rankValues, stripDomain, quantile } from "../js/charts/rank.js";

test("homesTick writes short axis labels", () => {
  assert.equal(homesTick(0), "0");
  assert.equal(homesTick(500), "500");
  assert.equal(homesTick(1500), "1.5k");
  assert.equal(homesTick(50_000), "50k");
  assert.equal(homesTick(-20_000), "-20k");
  assert.equal(homesTick(1_200_000), "1.2M");
  assert.equal(homesTick(8_000_000), "8M");
});

test("printWidth is a share of the printed width", () => {
  assert.equal(printWidth(500, 1000), 350);
  assert.equal(printWidth(0, 1000), 0);
});

const windows = {
  end_years: [2005, 2006, 2007, 2008],
  places: {
    a: { p: [10, 20, 30, 40], n: [20, 10, 30, null], pop: [1000, 1000, 1000, 1000] },
    b: { p: [5, 5, 5, 5], n: [1, 1, 1, 1], pop: [1000, 1000, 1000, 1000] },
    m: { p: [50, 50, 50, 50], n: [10, 10, 10, 10], pop: [9000, 9000, 9000, 9000] },
  },
};
const places = {
  a: { name: "A", kind: "county" },
  b: { name: "B", kind: "county", unavailable_before: 2007 },
  m: { name: "M", kind: "metro" },
};

test("needRows gives one row per end year and honors unavailable_before", () => {
  assert.deepEqual(needRows(windows, places, "a").map((r) => [r.end, r.p, r.n]), [
    [2005, 10, 20],
    [2006, 20, 10],
    [2007, 30, 30],
    [2008, 40, null],
  ]);
  assert.deepEqual(needRows(windows, places, "b").map((r) => r.p), [null, null, 5, 5]);
});

test("gapSegments splits at crossings and at missing points", () => {
  const segs = gapSegments([
    { end: 2005, p: 10, n: 20 },
    { end: 2006, p: 20, n: 10 },
    { end: 2007, p: 30, n: 30 },
    { end: 2008, p: 40, n: null },
    { end: 2009, p: 50, n: 40 },
  ]);
  // 2005 to 2006 crosses halfway; 2006 to 2007 is ahead and closes at 2007.
  assert.equal(segs.length, 2);
  assert.equal(segs[0].sign, "behind");
  assert.deepEqual(segs[0].points.map((q) => q.x), [2005, 2005.5]);
  assert.equal(segs[1].sign, "ahead");
  assert.deepEqual(segs[1].points.map((q) => q.x), [2005.5, 2006, 2007]);
  // The lone 2009 point has no neighbor, so it has no area.
  for (const s of segs) for (const q of s.points) assert.ok(Number.isFinite(q.p) && Number.isFinite(q.n));
});

test("the crash band covers 2006 to 2011", () => {
  assert.equal(CRASH.from, 2006);
  assert.equal(CRASH.to, 2011);
  assert.equal(CRASH.label, "2006 to 2011: housing crash");
});

const annual = {
  years: [2019, 2020, 2021, 2022, 2023, 2024],
  places: {
    a: { sf: [1, 2, 3, 4, 5, 6], u24: [0, 1, 0, 1, 0, 1], u5: [10, null, 10, 10, 10, 10], pop: [1, 1, 1, 1, 1, 1] },
  },
};

test("builtRows drops years with a missing type", () => {
  const rows = builtRows(annual, "a");
  assert.deepEqual(rows.map((r) => r.year), [2019, 2021, 2022, 2023, 2024]);
  assert.equal(rows[0].total, 11);
  assert.deepEqual(builtRows(annual, "zz"), []);
});

test("windowTotals sums the window's permit years", () => {
  assert.deepEqual(windowTotals(builtRows(annual, "a"), 2024), { sf: 18, u24: 2, u5: 40, years: 4 });
});

test("stackOf stacks single-family, then 2 to 4, then 5 or more", () => {
  assert.deepEqual(stackOf({ sf: 3, u24: 1, u5: 6 }), [
    { key: "sf", y0: 0, y1: 3 },
    { key: "u24", y0: 3, y1: 4 },
    { key: "u5", y0: 4, y1: 10 },
  ]);
});

test("rankValues ranks a kind among itself and leaves out unavailable places", () => {
  const counties = rankValues(windows, places, 2005, "county");
  assert.deepEqual([...counties.keys()].sort(), ["a"]);
  assert.equal(counties.get("a"), -10);
  assert.deepEqual([...rankValues(windows, places, 2007, "county").keys()].sort(), ["a", "b"]);
  assert.deepEqual([...rankValues(windows, places, 2005, "metro").keys()], ["m"]);
});

test("quantile and stripDomain keep zero and the place in view", () => {
  assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
  const values = Array.from({ length: 101 }, (_, i) => i - 50);
  const [lo, hi] = stripDomain(values, 10);
  assert.ok(lo <= -45 && lo >= -50);
  assert.ok(hi >= 45 && hi <= 50);
  // A place far out widens the domain to reach it.
  assert.equal(stripDomain(values, 300)[1], 300);
  // All positive values still show zero.
  assert.equal(stripDomain([5, 6, 7], 6)[0], 0);
});
