import { test } from "node:test";
import assert from "node:assert/strict";
import { nationalLede, millionsOrHomes, aboutHomes } from "../js/rules.js";

// Cut points that make a gap of -2.1 per 1,000 "Behind" and +3 "Ahead".
const TIGHT = [-20, -2, 2, 20];
// The real cut points from meta.json.
const REAL = [-25, -5, 5, 25];

test("nationalLede behind case", () => {
  assert.equal(
    nationalLede({ p: 7_900_000, n: 8_600_000, pop: 333_000_000, end: 2024, cuts: TIGHT }),
    "In the five years through 2024 the U.S. permitted 7.9 million homes. Household growth called for 8.6 million. That is about 700,000 short, or 2.1 homes per 1,000 residents.",
  );
});

test("nationalLede ahead case says more than", () => {
  assert.equal(
    nationalLede({ p: 9_000_000, n: 8_000_000, pop: 333_000_000, end: 2019, cuts: TIGHT }),
    "In the five years through 2019 the U.S. permitted 9.0 million homes. Household growth called for 8.0 million. That is about 1.0 million more than growth called for, or 3.0 homes per 1,000 residents.",
  );
});

test("nationalLede about even case, on the real 2020 to 2024 figures", () => {
  assert.equal(
    nationalLede({ p: 7_865_881, n: 8_526_485, pop: 340_003_797, end: 2024, cuts: REAL }),
    "In the five years through 2024 the U.S. permitted 7.9 million homes. Household growth called for 8.5 million. That is about 660,000 short, or 1.9 homes per 1,000 residents. That is close enough to call about even.",
  );
});

test("nationalLede about even case on the ahead side", () => {
  assert.equal(
    nationalLede({ p: 7_824_119, n: 7_809_300, pop: 341_784_857, end: 2025, cuts: REAL }),
    "In the five years through 2025 the U.S. permitted 7.8 million homes. Household growth called for 7.8 million. That is about 15,000 more than growth called for, or under 0.1 homes per 1,000 residents. That is close enough to call about even.",
  );
});

test("nationalLede falls back when homes needed is small or missing", () => {
  const plain = "In the five years through 2010 the U.S. permitted 4.2 million homes.";
  assert.equal(nationalLede({ p: 4_200_000, n: 50, pop: 300_000_000, end: 2010, cuts: REAL }), plain);
  assert.equal(nationalLede({ p: 4_200_000, n: -5000, pop: 300_000_000, end: 2010, cuts: REAL }), plain);
  assert.equal(nationalLede({ p: 4_200_000, n: null, pop: 300_000_000, end: 2010, cuts: REAL }), plain);
  assert.equal(
    nationalLede({ p: null, n: null, pop: null, end: 2010, cuts: REAL }),
    "Figures for the five years through 2010 are not available.",
  );
});

test("nationalLede never prints NaN, undefined or a minus sign", () => {
  for (const args of [
    { p: 7_900_000, n: 8_600_000, pop: null, end: 2024, cuts: REAL },
    { p: 7_900_000, n: 8_600_000, pop: 333_000_000, end: 2024 },
    { p: 8_600_000, n: 8_600_000, pop: 333_000_000, end: 2024, cuts: REAL },
  ]) {
    const text = nationalLede(args);
    assert.doesNotMatch(text, /NaN|undefined|null|-\d/);
  }
});

test("millionsOrHomes writes millions at 1 million and up", () => {
  assert.equal(millionsOrHomes(7_865_881), "7.9 million");
  assert.equal(millionsOrHomes(1_000_000), "1.0 million");
  assert.equal(millionsOrHomes(999_499), "999,000");
  assert.equal(millionsOrHomes(52_340), "52,000");
});

test("aboutHomes rounds to two significant figures, no sign", () => {
  assert.equal(aboutHomes(-660_604), "660,000");
  assert.equal(aboutHomes(52_340), "52,000");
  assert.equal(aboutHomes(14_819), "15,000");
  assert.equal(aboutHomes(987), "990");
  assert.equal(aboutHomes(47), "47");
  assert.equal(aboutHomes(1_249_000), "1.2 million");
});
