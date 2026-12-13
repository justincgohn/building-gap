import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as measure from "../js/measure.js";

const CASES = JSON.parse(readFileSync(new URL("../../shared/measure-cases.json", import.meta.url), "utf8"));
const CUTS = CASES.cuts;
const BREAKS = CASES.rate_breaks;

function close(got, want, key) {
  if (want === null || typeof want === "boolean") {
    assert.equal(got, want, key);
    return;
  }
  assert.equal(typeof got, "number", `${key} is ${got}`);
  assert.ok(Math.abs(got - want) <= 1e-9 + 1e-9 * Math.abs(want), `${key}: ${got} vs ${want}`);
}

function check(got, expected) {
  assert.deepEqual(Object.keys(got).sort(), Object.keys(expected).sort());
  for (const [key, want] of Object.entries(expected)) close(got[key], want, key);
}

function runWindow(c) {
  const { p, n, pop } = measure.window(c.inputs.permits, c.inputs.pop, c.inputs.hh_size, c.end);
  return { p, n, pop, ...measure.derive(p, n, pop, CUTS, BREAKS) };
}

function runMetro(c) {
  const m = measure.aggregateMetro(Object.keys(c.counties).sort(), c.counties);
  const { p, n, pop } = measure.window(m.permits, m.pop, m.hh_size, c.end);
  return { p, n, pop, ...measure.derive(p, n, pop, CUTS, BREAKS) };
}

for (const c of CASES.windows) {
  test(`window case ${c.name}`, () => check(runWindow(c), c.expected));
}

for (const c of CASES.metros) {
  test(`metro case ${c.name}`, () => {
    check(runMetro(c), c.expected);
    if (c.expected_inputs) {
      const m = measure.aggregateMetro(Object.keys(c.counties).sort(), c.counties);
      for (const [y, want] of Object.entries(c.expected_inputs.hh_size)) close(m.hh_size[y], want, `hh_size ${y}`);
      for (const [y, want] of Object.entries(c.expected_inputs.households)) close(m.households[y], want, `households ${y}`);
    }
  });
}

test("homes needed rounds half away from zero", () => {
  for (const c of CASES.needed_rounding) {
    assert.equal(measure.needed(c.change, c.size), c.n, `${c.change} / ${c.size}`);
  }
});

test("gap classes follow the cases", () => {
  for (const [x, want] of CASES.classify) assert.equal(measure.classOf(x, CUTS), want, `classOf(${x})`);
});

test("rate classes include their lower break", () => {
  for (const [x, want] of CASES.rate_classify) assert.equal(measure.rateClassOf(x, BREAKS), want, `rateClassOf(${x})`);
});

test("shrinking place: gap is permitted plus the loss, no ratio", () => {
  const c = CASES.windows.find((w) => w.name === "shrinking");
  const got = runWindow(c);
  assert.ok(got.n < 0);
  assert.equal(got.gap, got.p + Math.abs(got.n));
  assert.equal(got.ratio, null);
});

test("ratio only when homes needed is 100 or more", () => {
  assert.equal(measure.ratio(99, 99), null);
  assert.equal(measure.ratio(-5, -200), null);
  assert.equal(measure.ratio(250, 100), 2.5);
});

test("measure handles nulls", () => {
  const empty = [null, undefined];
  for (const x of empty) {
    assert.equal(measure.gap(x, 100), null);
    assert.equal(measure.gap(100, x), null);
    assert.equal(measure.gapPer1k(x, 100, 5000), null);
    assert.equal(measure.gapPer1k(100, x, 5000), null);
    assert.equal(measure.gapPer1k(100, 50, x), null);
    assert.equal(measure.ratio(x, 500), null);
    assert.equal(measure.ratio(500, x), null);
    assert.equal(measure.ratePer1k(x, 5000), null);
    assert.equal(measure.ratePer1k(100, x), null);
    assert.equal(measure.classOf(x, CUTS), null);
    assert.equal(measure.rateClassOf(x, BREAKS), null);
    assert.equal(measure.isSmall(x, 5000), null);
    assert.equal(measure.isSmall(100, x), null);
  }
  // A zero or negative population gives no rate, never Infinity or NaN.
  assert.equal(measure.gapPer1k(100, 50, 0), null);
  assert.equal(measure.ratePer1k(100, 0), null);
  assert.equal(measure.classOf(NaN, CUTS), null);
  // Not available for the window: p and n null together.
  const d = measure.derive(null, null, 12000, CUTS, BREAKS);
  for (const v of Object.values(d)) assert.equal(v, null);
  // No output of derive is ever NaN or undefined.
  for (const [p, n, pop] of [[null, 5, 100], [5, null, 100], [5, 5, null], [5, 5, 0], [undefined, undefined, undefined]]) {
    for (const [k, v] of Object.entries(measure.derive(p, n, pop, CUTS, BREAKS))) {
      assert.ok(v === null || typeof v === "boolean" || Number.isFinite(v), `${k} for ${p},${n},${pop}: ${v}`);
    }
  }
});

test("rank counts from the top and gives the share of others below", () => {
  const values = { a: 10, b: 5, c: 5, d: -3, e: null, f: 20 };
  assert.deepEqual(measure.rank("f", values), { rank: 1, of: 5, pct: 100 });
  assert.deepEqual(measure.rank("a", values), { rank: 2, of: 5, pct: 75 });
  // Ties share a rank.
  assert.deepEqual(measure.rank("b", values), { rank: 3, of: 5, pct: 25 });
  assert.deepEqual(measure.rank("c", values), { rank: 3, of: 5, pct: 25 });
  assert.deepEqual(measure.rank("d", values), { rank: 5, of: 5, pct: 0 });
  // A place not available is left out of ranks.
  assert.equal(measure.rank("e", values), null);
  assert.equal(measure.rank("zz", values), null);
  // Alone in its group: a rank, no share.
  assert.deepEqual(measure.rank("x", { x: 4 }), { rank: 1, of: 1, pct: null });
});

test("rank accepts a Map", () => {
  const values = new Map([["a", 1], ["b", 2], ["c", null]]);
  assert.deepEqual(measure.rank("a", values), { rank: 2, of: 2, pct: 0 });
});
