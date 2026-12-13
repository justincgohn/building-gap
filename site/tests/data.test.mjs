import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { windowFor } from "../js/data.js";

const windows = {
  end_years: [2023, 2024],
  places: { "48453": { p: [100, 120], n: [90, null], pop: [1000, 1100] } },
};

test("windowFor reads one place and end year", () => {
  assert.deepEqual(windowFor(windows, "48453", 2023), { p: 100, n: 90, pop: 1000 });
  assert.deepEqual(windowFor(windows, "48453", 2024), { p: 120, n: null, pop: 1100 });
});

test("windowFor returns nulls for an unknown place or year", () => {
  const none = { p: null, n: null, pop: null };
  assert.deepEqual(windowFor(windows, "99999", 2024), none);
  assert.deepEqual(windowFor(windows, "48453", 2010), none);
});

test("windowFor works on the real windows.json", () => {
  const real = JSON.parse(readFileSync(new URL("../data/windows.json", import.meta.url)));
  const end = real.end_years[real.end_years.length - 1];
  const us = windowFor(real, "us", end);
  assert.ok(us.p > 0 && us.n > 0 && us.pop > 300_000_000);
});
