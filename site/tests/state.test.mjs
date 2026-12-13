import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as state from "../js/state.js";

const meta = { end_years: [2005, 2006, 2019, 2024, 2025] };
const places = {
  us: { name: "United States", kind: "nation" },
  "42101": { name: "Philadelphia County", kind: "county", state: "PA", metro: "m37980" },
  "48453": { name: "Travis County", kind: "county", state: "TX", metro: "m12420" },
  "02063": { name: "Chugach Census Area", kind: "county", state: "AK", unavailable_before: 2027 },
  m37980: { name: "Philadelphia-Camden-Wilmington, PA-NJ-DE-MD", kind: "metro" },
  m12420: { name: "Austin-Round Rock-San Marcos, TX", kind: "metro" },
};
const loc = (search = "", hash = "") => ({ search, hash });
const read = (search, hash) => state.read(loc(search, hash), meta, places);

test("state reads old and bad links", () => {
  assert.deepEqual(read("", "#fips=42101"), { key: "42101", end: 2025, view: "gap", badPlace: false });
  assert.deepEqual(read("?metro=37980&end=2019"), { key: "m37980", end: 2019, view: "gap", badPlace: false });
  assert.deepEqual(read("?place=99999"), { key: null, end: 2025, view: "gap", badPlace: true });
  assert.deepEqual(read("?end=1999"), { key: null, end: 2025, view: "gap", badPlace: false });
  assert.equal(read("?view=rate").view, "rate");
  assert.equal(read("?view=map").view, "gap");
  assert.equal(read("?view=RATE").view, "gap");
});

test("state reads the canonical form", () => {
  assert.deepEqual(read("?place=m12420&end=2019&view=rate"), { key: "m12420", end: 2019, view: "rate", badPlace: false });
  assert.deepEqual(read("?place=48453"), { key: "48453", end: 2025, view: "gap", badPlace: false });
  assert.deepEqual(read(""), { key: null, end: 2025, view: "gap", badPlace: false });
});

test("state treats malformed places and years as bad and falls back", () => {
  for (const q of ["?place=4245", "?place=abcde", "?place=m1242", "?place=%3Cscript%3E", "?metro=99999", "?metro=m12420"]) {
    const s = read(q);
    assert.equal(s.key, null, q);
    assert.equal(s.badPlace, true, q);
  }
  assert.equal(read("", "#fips=99999").badPlace, true);
  for (const q of ["?end=2030", "?end=2019.5", "?end=abc", "?end=", "?end=2007"]) {
    assert.equal(read(q).end, 2025, q);
  }
});

test("state counts the nation key and an empty place as no place, not a bad link", () => {
  assert.deepEqual(read("?place=us"), { key: null, end: 2025, view: "gap", badPlace: false });
  assert.deepEqual(read("?place="), { key: null, end: 2025, view: "gap", badPlace: false });
  assert.equal(read("", "#main").badPlace, false);
});

test("a place unavailable for the window still opens", () => {
  assert.deepEqual(read("?place=02063&end=2025"), { key: "02063", end: 2025, view: "gap", badPlace: false });
});

test("state.write leaves out every default", () => {
  assert.equal(state.write({ key: null, end: 2025, view: "gap" }, meta), "");
  assert.equal(state.write({ key: "us", end: 2025, view: "gap" }, meta), "");
  assert.equal(state.write({ key: "48453", end: 2025, view: "gap" }, meta), "?place=48453");
  assert.equal(state.write({ key: "m12420", end: 2019, view: "rate" }, meta), "?place=m12420&end=2019&view=rate");
  assert.equal(state.write({ key: null, end: 2019, view: "gap" }, meta), "?end=2019");
  assert.equal(state.write({ key: null, end: 2025, view: "rate" }, meta), "?view=rate");
});

test("state.write without meta keeps the year, for citations", () => {
  assert.equal(state.write({ key: "48453", end: 2025, view: "gap" }), "?place=48453&end=2025");
  assert.equal(state.write({ key: "us", end: 2024, view: "rate" }), "?end=2024&view=rate");
});

test("read after write returns the same state", () => {
  for (const s of [
    { key: null, end: 2025, view: "gap" },
    { key: "42101", end: 2006, view: "rate" },
    { key: "m37980", end: 2025, view: "gap" },
  ]) {
    const back = read(state.write(s, meta));
    assert.deepEqual({ key: back.key, end: back.end, view: back.view }, s);
  }
});

test("old links normalize to the canonical query", () => {
  assert.equal(state.canonical(loc("", "#fips=42101"), meta, places), "?place=42101");
  assert.equal(state.canonical(loc("?metro=37980&end=2019"), meta, places), "?place=m37980&end=2019");
  assert.equal(state.canonical(loc("?place=99999&end=1999&view=x"), meta, places), "");
});

test("state reads real keys from places.json", () => {
  const realMeta = JSON.parse(readFileSync(new URL("../data/meta.json", import.meta.url), "utf8"));
  const realPlaces = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url), "utf8"));
  const latest = state.defaultEnd(realMeta);
  assert.equal(latest, realMeta.data_through.acs, "the default end is the last year with real ACS household size");
  assert.deepEqual(state.read(loc("", "#fips=42101"), realMeta, realPlaces).key, "42101");
  assert.deepEqual(state.read(loc("?metro=37980"), realMeta, realPlaces).key, "m37980");
  assert.deepEqual(state.read(loc("?place=99999"), realMeta, realPlaces), { key: null, end: latest, view: "gap", badPlace: true });
});

test("the default end is the latest end year with real ACS household size", () => {
  const acsMeta = { end_years: [2005, 2006, 2019, 2024, 2025], data_through: { bps: 2025, popest: 2025, acs: 2024 } };
  assert.equal(state.defaultEnd(acsMeta), 2024);
  assert.equal(state.defaultEnd(meta), 2025, "without data_through.acs it is the latest end year");
  assert.equal(state.defaultEnd({ ...acsMeta, data_through: { acs: 2025 } }), 2025);
  assert.equal(state.defaultEnd({ ...acsMeta, data_through: { acs: 2020 } }), 2019, "the latest end year at or before it");
  const r = (q) => state.read(loc(q), acsMeta, places);
  assert.equal(r("").end, 2024);
  assert.equal(r("?end=2025").end, 2025, "2025 stays on the slider");
  assert.equal(r("?end=2030").end, 2024);
  assert.equal(state.write({ key: null, end: 2024, view: "gap" }, acsMeta), "");
  assert.equal(state.write({ key: null, end: 2025, view: "gap" }, acsMeta), "?end=2025");
  assert.equal(state.write({ key: "48453", end: 2024, view: "gap" }, acsMeta), "?place=48453");
  assert.equal(state.canonical(loc("?place=48453&end=2024"), acsMeta, places), "?place=48453");
});
