import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cite from "../js/cite.js";
import { defaultEnd } from "../js/state.js";

const META = JSON.parse(readFileSync(new URL("../data/meta.json", import.meta.url), "utf8"));

const FIXED = {
  data_through: { bps: 2025, popest: 2025, acs: 2024 },
  sources: {
    bps: { publisher: "U.S. Census Bureau", series: "Building Permits Survey" },
    popest: { publisher: "U.S. Census Bureau", series: "Population Estimates" },
    acs: { publisher: "U.S. Census Bureau", series: "American Community Survey" },
    other: { publisher: "Someone Else", series: "Other Series" },
  },
};

test("sourceLine names one publisher once and the latest data year", () => {
  assert.equal(
    cite.sourceLine(FIXED, ["bps", "popest", "acs"]),
    "Source: U.S. Census Bureau, Building Permits Survey; Population Estimates; American Community Survey. Data through 2025 (household size through 2024).",
  );
  assert.equal(
    cite.sourceLine(FIXED, ["bps", "popest"]),
    "Source: U.S. Census Bureau, Building Permits Survey; Population Estimates. Data through 2025.",
  );
  assert.equal(
    cite.sourceLine(FIXED, ["acs"]),
    "Source: U.S. Census Bureau, American Community Survey. Data through 2024.",
  );
});

test("sourceLine names each publisher and skips unknown keys", () => {
  assert.equal(
    cite.sourceLine(FIXED, ["bps", "other", "nope"]),
    "Source: U.S. Census Bureau, Building Permits Survey; Someone Else, Other Series. Data through 2025.",
  );
});

test("sourceLine works on the real meta.json", () => {
  const s = cite.sourceLine(META, ["bps", "popest"]);
  assert.match(s, /^Source: U\.S\. Census Bureau, Building Permits Survey/);
  assert.match(s, /\. Data through \d{4}\.$/);
  assert.doesNotMatch(s, /undefined|null|NaN/);
});

test("line cites a county, a metro and the nation", () => {
  assert.equal(
    cite.line({ key: "48453", name: "Travis County, TX", end: 2024, view: "gap" }),
    "The Building Gap: Travis County, TX, the five years through 2024. By Justin C Gohn CRE MAI. https://justincgohn.github.io/building-gap/?place=48453&end=2024",
  );
  assert.equal(
    cite.line({ key: "m12420", name: "Austin-Round Rock-San Marcos, TX", end: 2023, view: "rate" }),
    "The Building Gap: Austin-Round Rock-San Marcos, TX, the five years through 2023, permits per 1,000 residents. By Justin C Gohn CRE MAI. https://justincgohn.github.io/building-gap/?place=m12420&end=2023&view=rate",
  );
  assert.equal(
    cite.line({ key: "us", name: "United States", end: 2024, view: "gap" }),
    "The Building Gap: United States, the five years through 2024. By Justin C Gohn CRE MAI. https://justincgohn.github.io/building-gap/?end=2024",
  );
});

test("line keeps the real latest and default end years in the link", () => {
  const latest = META.end_years.at(-1);
  const def = defaultEnd(META);
  assert.equal(
    cite.line({ key: "48453", name: "Travis County, TX", end: latest, view: "gap" }),
    `The Building Gap: Travis County, TX, the five years through ${latest}. By ${cite.BYLINE}. ${cite.SITE_URL}?place=48453&end=${latest}`,
  );
  assert.ok(cite.line({ key: "us", name: "United States", end: def, view: "gap" }).endsWith(`?end=${def}`));
});
