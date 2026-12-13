import { test } from "node:test";
import assert from "node:assert/strict";
import * as format from "../js/format.js";

test("homes rounds by size: thousands, hundreds, tens, exact under 100", () => {
  assert.equal(format.homes(1), "1");
  assert.equal(format.homes(3), "3");
  assert.equal(format.homes(9), "9");
  assert.equal(format.homes(-2), "-2");
  assert.equal(format.homes(-40), "-40");
  assert.equal(format.homes(99), "99");
  assert.equal(format.homes(105), "110");
  assert.equal(format.homes(52_340), "52,000");
  assert.equal(format.homes(4_380), "4,400");
  assert.equal(format.homes(870), "870");
  assert.equal(format.homes(-700_000), "-700,000");
});

test("homesWithNoun is singular only for one home", () => {
  assert.equal(format.homesWithNoun(1), "1 home");
  assert.equal(format.homesWithNoun(3), "3 homes");
  assert.equal(format.homesWithNoun(0), "0 homes");
  assert.equal(format.homesWithNoun(52_340), "52,000 homes");
  assert.equal(format.homesExact(-99), true);
  assert.equal(format.homesExact(100), false);
});

test("homes at the rounding edges", () => {
  assert.equal(format.homes(10_000), "10,000");
  assert.equal(format.homes(9_999), "10,000");
  assert.equal(format.homes(1_000), "1,000");
  assert.equal(format.homes(999), "1,000");
  assert.equal(format.homes(875), "880");
  assert.equal(format.homes(-875), "-880");
  assert.equal(format.homes(-4_350), "-4,400");
  assert.equal(format.homes(7_865_881), "7,866,000");
  assert.equal(format.homes(4), "4");
  assert.equal(format.homes(-4), "-4");
  assert.equal(format.homes(0), "0");
});

test("count writes a whole number in full with commas", () => {
  assert.equal(format.count(7_865_881), "7,865,881");
  assert.equal(format.count(-1_588), "-1,588");
  assert.equal(format.count(0), "0");
});

test("per1k gives one decimal", () => {
  assert.equal(format.per1k(21.43), "21.4");
  assert.equal(format.per1k(-58.333333333333336), "-58.3");
  assert.equal(format.per1k(8), "8.0");
  assert.equal(format.per1k(-0.04), "0.0");
});

test("ratio gives two decimals", () => {
  assert.equal(format.ratio(1.25), "1.25");
  assert.equal(format.ratio(0.8150908244061481), "0.82");
});

test("percentile is a whole number with a percent sign", () => {
  assert.equal(format.percentile(93.6), "94%");
  assert.equal(format.percentile(0), "0%");
});

test("ordinal suffixes", () => {
  assert.equal(format.ordinal(1), "1st");
  assert.equal(format.ordinal(2), "2nd");
  assert.equal(format.ordinal(3), "3rd");
  assert.equal(format.ordinal(11), "11th");
  assert.equal(format.ordinal(12), "12th");
  assert.equal(format.ordinal(13), "13th");
  assert.equal(format.ordinal(22), "22nd");
  assert.equal(format.ordinal(101), "101st");
  assert.equal(format.ordinal(111), "111th");
  assert.equal(format.ordinal(3142), "3142nd");
});

test("window labels never say Y-5 to Y", () => {
  assert.equal(format.windowLabel(2024), "the five years through 2024");
  assert.equal(format.windowSpan(2024), "2020 to 2024");
});

test("longDate writes an ISO date out", () => {
  assert.equal(format.longDate("2026-12-13"), "December 13, 2026");
  assert.throws(() => format.longDate("Dec 2026"), RangeError);
});
