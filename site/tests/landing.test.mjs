import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { metroRows, ranked, sortRows, signed, barParts, shortNote, LARGE_METRO, LIST_SIZE } from "../js/landing.js";

// Pop is for the end year. Gap per 1,000 = (p - n) / pop x 1,000.
const places = {
  us: { name: "United States", kind: "nation", state: null },
  m1: { name: "Alpha, TX", kind: "metro", state: "TX" },          // -20
  m2: { name: "Bravo, PA", kind: "metro", state: "PA" },          // +10
  m3: { name: "Charlie, OR", kind: "metro", state: "OR" },        // -5
  m4: { name: "Delta, ME", kind: "metro", state: "ME" },          // small population
  m5: { name: "Echo, CA", kind: "metro", state: "CA" },           // gap not available
  m6: { name: "Foxtrot, NV", kind: "metro", state: "NV" },        // small homes needed
  m7: { name: "Golf, WA", kind: "metro", state: "WA", unavailable_before: 2030 },
  "48453": { name: "Travis County", kind: "county", state: "TX" },
};
const windows = {
  end_years: [2024],
  places: {
    us: { p: [100], n: [100], pop: [1000] },
    m1: { p: [10_000], n: [30_000], pop: [1_000_000] },
    m2: { p: [30_000], n: [20_000], pop: [1_000_000] },
    m3: { p: [10_000], n: [12_500], pop: [500_000] },
    m4: { p: [9_000], n: [1_000], pop: [499_999] },
    m5: { p: [9_000], n: [null], pop: [800_000] },
    m6: { p: [9_000], n: [50], pop: [800_000] },
    m7: { p: [90_000], n: [1_000], pop: [800_000] },
    "48453": { p: [90_000], n: [1_000], pop: [1_300_000] },
  },
};

test("the large metro rule and list size", () => {
  assert.equal(LARGE_METRO, 500_000);
  assert.equal(LIST_SIZE, 10);
});

test("metroRows has every metro, with gap per 1,000 and the small flag", () => {
  const rows = metroRows(windows, places, 2024);
  assert.deepEqual(rows.map((r) => r.key).sort(), ["m1", "m2", "m3", "m4", "m5", "m6", "m7"]);
  const m1 = rows.find((r) => r.key === "m1");
  assert.equal(m1.gap1k, -20);
  assert.equal(m1.small, false);
  assert.equal(rows.find((r) => r.key === "m5").gap1k, null);
  assert.equal(rows.find((r) => r.key === "m6").small, true);
  assert.equal(rows.find((r) => r.key === "m7").gap1k, null, "unavailable_before wins");
});

test("ranked keeps large metros with a gap and no small flag, split by sign", () => {
  const { behind, ahead } = ranked(metroRows(windows, places, 2024));
  assert.deepEqual(behind.map((r) => r.key), ["m1", "m3"]);
  assert.deepEqual(ahead.map((r) => r.key), ["m2"]);
});

test("ranked stops at the list size", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ key: `m${i}`, pop: 600_000, gap1k: i - 15, small: false }));
  const { behind, ahead } = ranked(many, 10);
  assert.equal(behind.length, 10);
  assert.equal(behind[0].gap1k, -15);
  assert.equal(ahead.length, 10);
  assert.equal(ahead[0].gap1k, 14);
});

test("sortRows sorts by each column and keeps missing values last", () => {
  const rows = metroRows(windows, places, 2024);
  assert.deepEqual(sortRows(rows, "gap1k", "ascending").map((r) => r.key), ["m1", "m3", "m2", "m6", "m4", "m5", "m7"]);
  const desc = sortRows(rows, "gap1k", "descending").map((r) => r.key);
  assert.deepEqual(desc.slice(0, 2), ["m4", "m6"]);
  assert.deepEqual(desc.slice(-2).sort(), ["m5", "m7"]);
  assert.deepEqual(sortRows(rows, "name", "ascending").map((r) => r.key), ["m1", "m2", "m3", "m4", "m5", "m6", "m7"]);
  assert.deepEqual(sortRows(rows, "n", "descending").slice(-2).map((r) => r.key), ["m5", "m7"]);
  assert.equal(sortRows(rows, "pop", "descending")[0].pop, 1_000_000);
  assert.equal(sortRows(rows, "p", "ascending")[0].p, 9_000);
});

test("signed writes the gap per 1,000 with a sign", () => {
  assert.equal(signed(12.34), "+12.3");
  assert.equal(signed(-4.06), "-4.1");
  assert.equal(signed(0.04), "0.0");
  assert.equal(signed(-0.04), "0.0");
  assert.equal(signed(null), "Not available");
});

test("barParts places a diverging bar on a shared scale", () => {
  assert.deepEqual(barParts(-20, 40), { side: "behind", start: 25, width: 25 });
  assert.deepEqual(barParts(10, 40), { side: "ahead", start: 50, width: 12.5 });
  assert.deepEqual(barParts(80, 40), { side: "ahead", start: 50, width: 50 });
  assert.deepEqual(barParts(0, 40), { side: "ahead", start: 50, width: 0 });
});

test("ranked on the real data: up to 10 each side, all large, no overlap", () => {
  const realPlaces = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url)));
  const realWindows = JSON.parse(readFileSync(new URL("../data/windows.json", import.meta.url)));
  for (const end of [2005, 2010, 2024, realWindows.end_years.at(-1)]) {
    const rows = metroRows(realWindows, realPlaces, end);
    assert.equal(rows.length, 387);
    const { behind, ahead } = ranked(rows);
    // In the 2005 boom only 3 large metros were behind; the list is short, not padded.
    const full = end >= 2010;
    assert.ok(full ? behind.length === 10 : behind.length > 0 && behind.length <= 10, `behind ${end}`);
    assert.equal(ahead.length, 10, `ahead ${end}`);
    for (const r of [...behind, ...ahead]) {
      assert.ok(r.pop >= 500_000 && !r.small && Number.isFinite(r.gap1k));
    }
    assert.ok(behind.every((r) => r.gap1k < 0) && ahead.every((r) => r.gap1k > 0));
  }
});

test("shortNote says how many large metros were on a side", () => {
  assert.equal(shortNote(3, "behind"), "Only 3 large metros were behind in this window.");
  assert.equal(shortNote(1, "ahead"), "Only 1 large metro was ahead in this window.");
  assert.equal(shortNote(0, "behind"), "No large metro was behind in this window.");
});
