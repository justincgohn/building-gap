import { test } from "node:test";
import assert from "node:assert/strict";
import { fillFor, rateLabels, gapLabels, valueFor, hoverText, scalePosition, sliderRange, classSummary } from "../js/map.js";

const CUTS = [-20, -5, 5, 20];
const BREAKS = [2, 7, 14, 25];

test("fillFor maps each gap class to its variable", () => {
  assert.equal(fillFor(-30, CUTS, "gap"), "--gap-0");
  assert.equal(fillFor(-20, CUTS, "gap"), "--gap-1");
  assert.equal(fillFor(-5, CUTS, "gap"), "--gap-2");
  assert.equal(fillFor(0, CUTS, "gap"), "--gap-2");
  assert.equal(fillFor(5, CUTS, "gap"), "--gap-2");
  assert.equal(fillFor(12, CUTS, "gap"), "--gap-3");
  assert.equal(fillFor(20, CUTS, "gap"), "--gap-3");
  assert.equal(fillFor(20.1, CUTS, "gap"), "--gap-4");
});

test("fillFor uses the sequential set in the rate view", () => {
  assert.equal(fillFor(1.9, BREAKS, "rate"), "--rate-0");
  assert.equal(fillFor(2, BREAKS, "rate"), "--rate-1");
  assert.equal(fillFor(7, BREAKS, "rate"), "--rate-2");
  assert.equal(fillFor(13.9, BREAKS, "rate"), "--rate-2");
  assert.equal(fillFor(14, BREAKS, "rate"), "--rate-3");
  assert.equal(fillFor(80, BREAKS, "rate"), "--rate-4");
});

test("fillFor gives --na for a missing value in either view", () => {
  for (const view of ["gap", "rate"]) {
    assert.equal(fillFor(null, CUTS, view), "--na");
    assert.equal(fillFor(undefined, CUTS, view), "--na");
    assert.equal(fillFor(NaN, CUTS, view), "--na");
  }
});

test("rateLabels names each class from the breaks", () => {
  assert.deepEqual(rateLabels(BREAKS), ["Under 2", "2 to 7", "7 to 14", "14 to 25", "25 and up"]);
});

test("gapLabels gives each class its range", () => {
  assert.deepEqual(gapLabels(CUTS), ["Under -20", "-20 to -5", "-5 to 5", "5 to 20", "Over 20"]);
});

const windows = {
  end_years: [2006, 2007],
  places: {
    "08001": { p: [null, 19025], n: [null, 9025], pop: [null, 400000] },
    "02063": { p: [null, null], n: [null, null], pop: [null, null] },
    "48453": { p: [500, 600], n: [400, 700], pop: [100000, 100000] },
    "02105": { p: [10, 12], n: [1, 2], pop: [2000, 2000] },
  },
};
const places = {
  "08001": { name: "Adams County", state: "CO", unavailable_before: 2007 },
  "02063": { name: "Chugach Census Area", state: "AK", unavailable_before: 2027 },
  "48453": { name: "Travis County", state: "TX" },
  "02105": { name: "Hoonah-Angoon Census Area", state: "AK", unavailable_before: 2018 },
};

test("valueFor gives gap or rate per 1,000 for a place and year", () => {
  assert.equal(valueFor(windows, places, "48453", 2006, "gap"), 1);
  assert.equal(valueFor(windows, places, "48453", 2007, "gap"), -1);
  assert.equal(valueFor(windows, places, "48453", 2007, "rate"), 6);
});

test("valueFor is null before a place's first available year", () => {
  assert.equal(valueFor(windows, places, "08001", 2006, "gap"), null);
  assert.ok(valueFor(windows, places, "08001", 2007, "gap") > 0);
  // Data present but the place says it is not available yet: still null.
  assert.equal(valueFor(windows, places, "02105", 2007, "rate"), null);
});

test("valueFor is null in every year for a place available after every window", () => {
  for (const y of windows.end_years) {
    assert.equal(valueFor(windows, places, "02063", y, "gap"), null);
    assert.equal(valueFor(windows, places, "02063", y, "rate"), null);
  }
});

test("valueFor is null for an unknown place or year", () => {
  assert.equal(valueFor(windows, places, "99999", 2007, "gap"), null);
  assert.equal(valueFor(windows, places, "48453", 2030, "gap"), null);
});

test("hoverText gives place, value with unit, and class", () => {
  assert.deepEqual(hoverText(places["48453"], 21.43, "gap", CUTS), {
    place: "Travis County, TX",
    value: "Gap: +21.4 homes per 1,000 residents",
    label: "Well ahead",
  });
  assert.deepEqual(hoverText(places["48453"], -3.25, "gap", CUTS), {
    place: "Travis County, TX",
    value: "Gap: -3.3 homes per 1,000 residents",
    label: "About even",
  });
  assert.deepEqual(hoverText(places["48453"], 15, "rate", BREAKS), {
    place: "Travis County, TX",
    value: "15.0 homes permitted per 1,000 residents",
    label: "14 to 25",
  });
});

test("hoverText never shows a signed zero", () => {
  assert.equal(hoverText(places["48453"], 0.02, "gap", CUTS).value, "Gap: 0.0 homes per 1,000 residents");
  assert.equal(hoverText(places["48453"], -0.04, "gap", CUTS).value, "Gap: 0.0 homes per 1,000 residents");
});

test("hoverText says not available for a missing value", () => {
  assert.deepEqual(hoverText(places["02063"], null, "gap", CUTS), {
    place: "Chugach Census Area, AK",
    value: "Not available for this window",
    label: "",
  });
});

test("scalePosition places a value on five equal class boxes", () => {
  assert.equal(scalePosition(0, BREAKS), 0);
  assert.equal(scalePosition(2, BREAKS), 0.2);
  assert.equal(scalePosition(14, BREAKS), 0.6);
  assert.ok(Math.abs(scalePosition(19.5, BREAKS) - 0.7) < 1e-12);
  assert.equal(scalePosition(25, BREAKS), 0.8);
  assert.equal(scalePosition(1000, BREAKS), 1);
  assert.equal(scalePosition(-4, BREAKS), 0);
  assert.equal(scalePosition(null, BREAKS), null);
});

test("sliderRange runs 2005 to the latest end year", () => {
  assert.deepEqual(sliderRange({ end_years: [2005, 2006, 2025] }), { min: 2005, max: 2025 });
});

test("classSummary reads plainly in both views", () => {
  assert.equal(
    classSummary([312, 646, 687, 608, 629], "rate", BREAKS),
    "312 under 2 per 1,000, 646 at 2 to 7, 687 at 7 to 14, 608 at 14 to 25, 629 at 25 and up",
  );
  assert.equal(
    classSummary([108, 291, 656, 1421, 666], "gap", [-20, -5, 5, 20]),
    "108 well behind, 291 behind, 656 about even, 1,421 ahead, 666 well ahead",
  );
});
