import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nationalLede,
  millionsOrHomes,
  aboutHomes,
  placeHeadline,
  householdNote,
  rankSentence,
  notAvailable,
  needTitle,
  builtTitle,
  rankTitle,
  rankFigure,
  ratioFigure,
  membersTitle,
  householdSizeNote,
} from "../js/rules.js";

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

test("nationalLede on the real 2020 to 2024 figures: About even class, but a gap this large is not called about even", () => {
  assert.equal(
    nationalLede({ p: 7_865_881, n: 8_526_485, pop: 340_003_797, end: 2024, cuts: REAL }),
    "In the five years through 2024 the U.S. permitted 7.9 million homes. Household growth called for 8.5 million. That is about 660,000 short, or 1.9 homes per 1,000 residents.",
  );
});

test("nationalLede gives the count and drops about even for a 1.3 million gap in the About even class", () => {
  const text = nationalLede({ p: 7_000_000, n: 8_300_000, pop: 340_000_000, end: 2024, cuts: REAL });
  assert.equal(
    text,
    "In the five years through 2024 the U.S. permitted 7.0 million homes. Household growth called for 8.3 million. That is about 1.3 million short, or 3.8 homes per 1,000 residents.",
  );
  assert.doesNotMatch(text, /about even/);
});

test("placeHeadline gives the count for a 1.3 million gap in the About even class", () => {
  // -1.3 million on 340 million residents is -3.8 per 1,000: About even.
  assert.equal(
    placeHeadline({ name: "A Metro", p: 7_000_000, n: 8_300_000, pop: 340_000_000, end: 2024, cuts: REAL }),
    "A Metro permitted 1,300,000 fewer homes than its growth called for in the five years through 2024.",
  );
  assert.equal(
    placeHeadline({ name: "A Metro", p: 8_300_000, n: 7_000_000, pop: 340_000_000, end: 2024, cuts: REAL }),
    "A Metro permitted 1,300,000 more homes than its growth called for in the five years through 2024.",
  );
});

test("nationalLede drops about for a gap under 100", () => {
  assert.match(
    nationalLede({ p: 1040, n: 1000, pop: 50_000, end: 2024, cuts: REAL }),
    /That is 40 more than growth called for/,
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

// ---------- Task 9: the place detail ----------


test("placeHeadline ahead case says more", () => {
  // gap 52,000 on 1.3 million residents is +40 per 1,000: Well ahead.
  assert.equal(
    placeHeadline({ name: "Travis County", p: 170_000, n: 118_000, pop: 1_300_000, end: 2024, cuts: REAL }),
    "Travis County permitted 52,000 more homes than its growth called for in the five years through 2024.",
  );
});

test("placeHeadline behind case says fewer", () => {
  // gap -12,000 on 1 million residents is -12 per 1,000: Behind.
  assert.equal(
    placeHeadline({ name: "Travis County", p: 100_000, n: 112_000, pop: 1_000_000, end: 2024, cuts: REAL }),
    "Travis County permitted 12,000 fewer homes than its growth called for in the five years through 2024.",
  );
});

test("placeHeadline about even case says about as many", () => {
  // gap -2,000 on 1 million residents is -2 per 1,000: About even.
  assert.equal(
    placeHeadline({ name: "Travis County", p: 100_000, n: 102_000, pop: 1_000_000, end: 2024, cuts: REAL }),
    "Travis County permitted about as many homes as its growth called for in the five years through 2024.",
  );
});

test("placeHeadline rounds homes with the sentence rule", () => {
  // 4,567 more on 100,000 residents is +45.7: Well ahead, nearest hundred.
  assert.match(
    placeHeadline({ name: "A County", p: 10_000, n: 5_433, pop: 100_000, end: 2015, cuts: REAL }),
    /permitted 4,600 more homes/,
  );
  // 987 fewer on 30,000 residents is -32.9: Well behind, nearest ten.
  assert.match(
    placeHeadline({ name: "B County", p: 13, n: 1000, pop: 30_000, end: 2015, cuts: REAL }),
    /permitted 990 fewer homes/,
  );
});

test("sentence for shrinking place", () => {
  // Households fell (n < 0) and population fell too.
  const text = placeHeadline({
    name: "Allegheny County", p: 14_595, n: -13_114, pop: 1_227_174, popStart: 1_250_000, end: 2024, cuts: REAL,
  });
  assert.equal(
    text,
    "Allegheny County needed no new homes for its growth in the five years through 2024: its population fell, and its households fell by about 13,000. It still permitted 15,000 homes, more than its growth called for.",
  );
  assert.match(text, /population fell/);
  assert.match(text, /still permitted 15,000 homes/);
  assert.doesNotMatch(text, /-\d|NaN|undefined/);
});

test("shrinking place with 1 to 9 homes permitted gives exact counts", () => {
  const base = { name: "D County", n: -558, pop: 8_029, popStart: 8_400, end: 2025, cuts: REAL };
  assert.match(placeHeadline({ ...base, p: 1 }), /It still permitted 1 home, more than/);
  assert.match(placeHeadline({ ...base, p: 3 }), /It still permitted 3 homes, more than/);
  assert.match(placeHeadline({ ...base, p: 9 }), /It still permitted 9 homes, more than/);
  for (const p of [1, 3, 9]) assert.doesNotMatch(placeHeadline({ ...base, p }), /permitted 0 homes/);
});

test("shrinking place with households down under 100 gives the exact count, without about", () => {
  const base = { name: "E County", p: 28, pop: 3_687, popStart: 3_900, end: 2021, cuts: REAL };
  assert.match(placeHeadline({ ...base, n: -2 }), /its households fell by 2\./);
  assert.match(placeHeadline({ ...base, n: -40 }), /its households fell by 40\./);
  assert.doesNotMatch(placeHeadline({ ...base, n: -2 }), /about|fell by 0/);
  assert.match(placeHeadline({ ...base, n: -340 }), /fell by about 340\./);
});

test("placeHeadline gives an exact gap under 100, with one home singular", () => {
  // 1 fewer on 50 residents is -20 per 1,000: Behind.
  assert.match(placeHeadline({ name: "F County", p: 9, n: 10, pop: 50, end: 2015, cuts: REAL }), /permitted 1 fewer home than/);
  // 7 fewer on 300 residents is -23.3: Behind.
  assert.match(placeHeadline({ name: "F County", p: 3, n: 10, pop: 300, end: 2015, cuts: REAL }), /permitted 7 fewer homes than/);
});

test("sentence for shrinking place when only households fell", () => {
  const text = placeHeadline({ name: "C County", p: 0, n: -340, pop: 50_000, popStart: 49_000, end: 2020, cuts: REAL });
  assert.equal(
    text,
    "C County needed no new homes for its growth in the five years through 2020: its households fell by about 340. It permitted no homes.",
  );
  // Without the start population the sentence makes no claim about it.
  assert.doesNotMatch(
    placeHeadline({ name: "C County", p: 120, n: -340, pop: 50_000, end: 2020, cuts: REAL }),
    /population/,
  );
});

test("householdNote: population fell but homes were still needed", () => {
  assert.equal(
    householdNote({ n: 66_330, pop: 1_572_735, popStart: 1_605_405 }),
    "Its population fell, but smaller households meant it still needed homes.",
  );
  // Population rose: no note. Households fell: the headline covers it.
  assert.equal(householdNote({ n: 66_330, pop: 1_605_405, popStart: 1_572_735 }), "");
  assert.equal(householdNote({ n: -500, pop: 90_000, popStart: 100_000 }), "");
  assert.equal(householdNote({ n: 500, pop: 90_000, popStart: null }), "");
});

test("rankSentence ahead and behind, counties and metros", () => {
  assert.equal(
    rankSentence({ gapPer1k: 21.04, rank: 189, of: 3144, pct: 94.0, kind: "county", total: 3144 }),
    "That is 21.0 more homes per 1,000 residents, ahead of 94% of U.S. counties.",
  );
  // Behind: the share of places with a higher value, from the rank.
  assert.equal(
    rankSentence({ gapPer1k: -12.34, rank: 301, of: 387, pct: 22.0, kind: "metro", total: 387 }),
    "That is 12.3 fewer homes per 1,000 residents, behind 78% of U.S. metros.",
  );
});

test("rankSentence names the count when places are left out", () => {
  assert.equal(
    rankSentence({ gapPer1k: 4, rank: 1000, of: 3140, pct: 68.2, kind: "county", total: 3144 }),
    "That is 4.0 more homes per 1,000 residents, ahead of 68% of the 3,140 U.S. counties with data.",
  );
  assert.equal(rankSentence({ gapPer1k: null, rank: null, of: 0, pct: null, kind: "county" }), "");
});

test("detail shows not available", () => {
  assert.equal(
    notAvailable({ name: "Chugach Census Area", end: 2024, note: "Permits for this area are reported on today's lines only from 2023." }),
    "Figures for Chugach Census Area are not available for the five years through 2024. Permits for this area are reported on today's lines only from 2023.",
  );
  assert.equal(
    notAvailable({ name: "Adams County", end: 2005, first: 2007 }),
    "Figures for Adams County are not available for the five years through 2005. They start with the five years through 2007.",
  );
  const plain = notAvailable({ name: "D County", end: 2010 });
  assert.equal(plain, "Figures for D County are not available for the five years through 2010.");
  assert.doesNotMatch(plain, /NaN|undefined|null/);
  // The headline falls back to the same words when a figure is missing.
  assert.equal(
    placeHeadline({ name: "D County", p: 10, n: null, pop: 100, end: 2010, cuts: REAL }),
    plain,
  );
});

test("needTitle counts the windows ahead and behind", () => {
  const rows = (pairs) => pairs.map(([p, n], i) => ({ end: 2005 + i, p, n }));
  assert.equal(
    needTitle({ name: "A County", rows: rows([[5, 1], [5, 1], [1, 5]]) }),
    "A County permitted more homes than its growth called for in 2 of 3 five-year windows.",
  );
  assert.equal(
    needTitle({ name: "A County", rows: rows([[1, 5], [1, 5], [5, 1]]) }),
    "A County permitted fewer homes than its growth called for in 2 of 3 five-year windows.",
  );
  assert.equal(
    needTitle({ name: "A County", rows: rows([[1, 5], [1, 5], [null, 5]]) }),
    "A County permitted fewer homes than its growth called for in every five-year window shown.",
  );
  assert.equal(
    needTitle({ name: "A County", rows: rows([[9, 5], [9, -5]]) }),
    "A County permitted more homes than its growth called for in every five-year window shown.",
  );
});

test("builtTitle names the largest building type in the window", () => {
  assert.equal(
    builtTitle({ end: 2024, sf: 620, u24: 30, u5: 350 }),
    "Most homes permitted in 2020 to 2024 were single-family: 62%.",
  );
  assert.equal(
    builtTitle({ end: 2024, sf: 400, u24: 100, u5: 500 }),
    "The largest share of homes permitted in 2020 to 2024 was in buildings of 5 or more units: 50%.",
  );
  // 50.8% rounds to 51%, which is "most"; 50.4% rounds to 50%, which is not.
  assert.equal(
    builtTitle({ end: 2024, sf: 400, u24: 92, u5: 508 }),
    "Most homes permitted in 2020 to 2024 were in buildings of 5 or more units: 51%.",
  );
  assert.match(builtTitle({ end: 2024, sf: 400, u24: 100, u5: 504 }), /^The largest share/);
  // Fewer than five years with figures: the span names the years there are.
  assert.equal(
    builtTitle({ end: 2025, sf: 2, u24: 0, u5: 1, from: 2023 }),
    "Most homes permitted in 2023 to 2025 were single-family: 67%.",
  );
  assert.equal(
    builtTitle({ end: 2024, sf: 0, u24: 0, u5: 0 }),
    "No homes were permitted in 2020 to 2024.",
  );
});

test("rankTitle and membersTitle", () => {
  assert.equal(
    rankTitle({ name: "Travis County", rank: 312, of: 3142, kind: "county" }),
    "Travis County ranks 312th of 3,142 counties by gap per 1,000, counting from the furthest ahead.",
  );
  assert.match(rankTitle({ name: "Travis County", rank: 1447, of: 3142, kind: "county" }), /ranks 1,447th of 3,142/);
  assert.equal(
    membersTitle({ behind: 3, of: 5 }),
    "3 of the 5 counties in this metro permitted fewer homes than their growth called for.",
  );
  assert.equal(membersTitle({ behind: 0, of: 2 }), "None of the 2 counties in this metro permitted fewer homes than their growth called for.");
  assert.equal(membersTitle({ behind: 4, of: 4 }), "All 4 counties in this metro permitted fewer homes than their growth called for.");
  assert.equal(membersTitle({ behind: 1, of: 1 }), "The metro's one county permitted fewer homes than its growth called for.");
  assert.equal(membersTitle({ behind: 0, of: 1 }), "The metro's one county permitted at least as many homes as its growth called for.");
});

test("ratioFigure shows two decimals only when homes needed is at least 100", () => {
  assert.equal(ratioFigure(1070, 1000), "1.07");
  assert.equal(ratioFigure(250, 100), "2.50");
  assert.equal(ratioFigure(50, 99), null);
  assert.equal(ratioFigure(500, -13114), null);
  assert.equal(ratioFigure(null, 1000), null);
});

test("rankFigure writes the rank with separators", () => {
  assert.equal(rankFigure({ rank: 1447, of: 3142 }), "1,447th of 3,142");
  assert.equal(rankFigure({ rank: 1, of: 387 }), "1st of 387");
  assert.equal(rankFigure({ rank: 112, of: 387 }), "112th of 387");
});

test("householdSizeNote shows only for an end year past the last ACS year", () => {
  assert.equal(
    householdSizeNote({ end: 2025, acs: 2024 }),
    "2025 uses the 2024 household size. The 2021 to 2025 Census survey is not out yet.",
  );
  assert.equal(householdSizeNote({ end: 2024, acs: 2024 }), "");
  assert.equal(householdSizeNote({ end: 2019, acs: 2024 }), "");
  assert.equal(householdSizeNote({ end: 2025, acs: undefined }), "");
});
