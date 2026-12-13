import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFigures, figureItems, memberRows } from "../js/detail.js";
import { rankValues } from "../js/charts/rank.js";
import { rank } from "../js/measure.js";

// Illustrative figures only. Two windows; county b has no figures before 2007.
const windows = {
  end_years: [2005, 2024],
  places: {
    a: { p: [5000, 1070], n: [4000, 1000], pop: [100000, 110000] },
    b: { p: [800, 300], n: [700, 50], pop: [20000, 21000] },
    c: { p: [200, 900], n: [100, 1200], pop: [30000, 31000] },
  },
};
const places = {
  a: { name: "A County", kind: "county", state: "TX", metro: "m1" },
  b: { name: "B County", kind: "county", state: "TX", metro: "m1", unavailable_before: 2007 },
  c: { name: "C County", kind: "county", state: "TX", metro: "m1" },
  m1: { name: "Metro, TX", kind: "metro", counties: ["a", "b", "c"] },
};
const CUTS = [-25, -5, 5, 25];

test("a place unavailable for the window has no figures, no rank and no member numbers", () => {
  const f = placeFigures(windows, places.b, "b", 2005);
  assert.equal(f.off, true);
  assert.deepEqual(figureItems(f, { end: 2005, cuts: CUTS, r: null }), []);
  assert.equal(rank("b", rankValues(windows, places, 2005, "county")), null);
  const row = memberRows(windows, places, "m1", 2005).find((r) => r.key === "b");
  assert.deepEqual([row.p, row.n, row.pop, row.gap1k], [null, null, null, null]);
  // Missing rows sort last.
  assert.equal(memberRows(windows, places, "m1", 2005).at(-1).key, "b");
});

test("figureItems: exact gap, ratio when needed is at least 100, rank figure", () => {
  const f = placeFigures(windows, places.a, "a", 2024);
  const items = figureItems(f, { end: 2024, cuts: CUTS, r: { rank: 1447, of: 3142 } });
  const by = Object.fromEntries(items.map((i) => [i.label, i.value]));
  assert.equal(by.Gap, "+70");
  assert.equal(by["Homes permitted per home needed"], "1.07");
  assert.equal(by["Rank, from furthest ahead"], "1,447th of 3,142");
  assert.equal(by.Population, "110,000");
  assert.ok(!items.some((i) => /NaN|null|undefined/.test(i.value + i.note)));
});

test("figureItems leaves out the ratio when homes needed is under 100", () => {
  const f = placeFigures(windows, places.b, "b", 2024);
  const labels = figureItems(f, { end: 2024, cuts: CUTS, r: null }).map((i) => i.label);
  assert.ok(!labels.includes("Homes permitted per home needed"));
  assert.ok(!labels.includes("Rank, from furthest ahead"));
  assert.equal(labels.length, 5);
});
