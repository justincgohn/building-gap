import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIndex, find, normalize, labelFor } from "../js/search.js";

const places = {
  us: { name: "United States", kind: "nation", state: null },
  m38900: { name: "Portland-Vancouver-Hillsboro, OR-WA", kind: "metro", state: "OR-WA", short: ["Portland", "Vancouver", "Hillsboro"] },
  m38860: { name: "Portland-South Portland, ME", kind: "metro", state: "ME", short: ["Portland", "South Portland"] },
  m12420: { name: "Austin-Round Rock-San Marcos, TX", kind: "metro", state: "TX", short: ["Austin", "Round Rock", "San Marcos"] },
  m37980: { name: "Philadelphia-Camden-Wilmington, PA-NJ-DE-MD", kind: "metro", state: "PA-NJ-DE-MD", short: ["Philadelphia", "Camden", "Wilmington"] },
  "48453": { name: "Travis County", kind: "county", state: "TX", metro: "m12420" },
  "42101": { name: "Philadelphia County", kind: "county", state: "PA", metro: "m37980" },
  "99001": { name: "Portland County", kind: "county", state: "XX" },
  "99002": { name: "East Portland County", kind: "county", state: "YY" },
  "35013": { name: "Doña Ana County", kind: "county", state: "NM" },
};
const population = { m38900: 2_500_000, m38860: 560_000, "99001": 5000, "99002": 90_000, "48453": 1_300_000 };

test("normalize drops case, accents and punctuation", () => {
  assert.equal(normalize("Doña Ana County, NM"), "dona ana county nm");
  assert.equal(normalize("  Winston-Salem "), "winston salem");
  assert.equal(normalize("St. Louis"), "st louis");
});

test("labelFor names each kind", () => {
  assert.equal(labelFor(places["48453"]), "Travis County, TX");
  assert.equal(labelFor(places.m12420), "Austin-Round Rock-San Marcos, TX");
  assert.equal(labelFor(places.us), "United States");
});

test("search ranks metros first and keeps all matches", () => {
  const index = buildIndex(places, population);
  const got = find(index, "Portland");
  assert.deepEqual(
    got.map((r) => r.key),
    // Metros by population (both prefix matches), then the prefix county,
    // then the substring county even though it is larger.
    ["m38900", "m38860", "99001", "99002"],
  );
  assert.deepEqual(got[0], { key: "m38900", label: "Portland-Vancouver-Hillsboro, OR-WA", kind: "metro" });
  assert.equal(got[2].label, "Portland County, XX");
});

test("search finds a county by lower case name", () => {
  const got = find(buildIndex(places, population), "travis");
  assert.deepEqual(got, [{ key: "48453", label: "Travis County, TX", kind: "county" }]);
});

test("search finds the metro then the county for philadelphia", () => {
  const got = find(buildIndex(places, population), "philadelphia");
  assert.deepEqual(got.map((r) => r.key), ["m37980", "42101"]);
});

test("search matches short names, name with state, and accents", () => {
  const index = buildIndex(places, population);
  assert.deepEqual(find(index, "austin").map((r) => r.key), ["m12420"]);
  assert.deepEqual(find(index, "round rock").map((r) => r.key), ["m12420"]);
  assert.deepEqual(find(index, "travis county, tx").map((r) => r.key), ["48453"]);
  assert.deepEqual(find(index, "dona ana").map((r) => r.key), ["35013"]);
  assert.deepEqual(find(index, "DOÑA").map((r) => r.key), ["35013"]);
  assert.deepEqual(find(index, "united").map((r) => r.key), ["us"]);
});

test("search respects the limit and ignores an empty query", () => {
  const index = buildIndex(places, population);
  assert.equal(find(index, "portland", 2).length, 2);
  assert.deepEqual(find(index, ""), []);
  assert.deepEqual(find(index, "  , "), []);
  assert.deepEqual(find(index, "zzzz"), []);
});

test("search on the real places: Portland, Washington, Kansas City", () => {
  const real = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url)));
  const index = buildIndex(real);
  const portland = find(index, "Portland", 50);
  assert.deepEqual(portland.slice(0, 2).map((r) => r.key).sort(), ["m38860", "m38900"]);
  const washington = find(index, "Washington", 100);
  assert.equal(washington[0].kind, "metro");
  const firstCounty = washington.findIndex((r) => r.kind === "county");
  assert.ok(firstCounty > 0);
  assert.ok(washington.slice(firstCounty).every((r) => r.kind === "county"));
  assert.ok(washington.filter((r) => r.kind === "county").length >= 30);
  assert.ok(washington.every((r) => /, [A-Z]{2}/.test(r.label)));
  const kc = find(index, "Kansas City", 50);
  assert.ok(kc.some((r) => r.key === "m28140"));
});
