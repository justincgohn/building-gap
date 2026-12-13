// The methodology page states live figures. Each one is marked with a data
// attribute naming where it comes from, and this test recomputes it from
// site/data. A rebuild that changes a figure fails here until the page is
// updated. The worked sentences and citations are checked against the same
// rule and cite functions the main page uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as format from "../js/format.js";
import * as cite from "../js/cite.js";
import * as rules from "../js/rules.js";
import { headingName, sentenceName } from "../js/detail.js";
import { rankValues } from "../js/charts/rank.js";
import { gap, gapPer1k, ratio, ratePer1k, classOf, rateClassOf, rank } from "../js/measure.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const html = read("../methodology.html");
const meta = JSON.parse(read("../data/meta.json"));
const places = JSON.parse(read("../data/places.json"));
const windows = JSON.parse(read("../data/windows.json"));

const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const marks = (attr) =>
  [...html.matchAll(new RegExp(`<span ${attr}="([^"]+)">([^<]*)</span>`, "g"))].map((m) => ({ spec: m[1], shown: m[2] }));

function win(key, end) {
  const i = windows.end_years.indexOf(end);
  const r = windows.places[key];
  return { p: r.p[i], n: r.n[i], pop: r.pop[i] };
}

function available(place, end) {
  return place.unavailable_before == null || place.unavailable_before <= end;
}

function metaValue(path) {
  if (path === "generated") return format.longDate(meta.generated);
  const [head, ...rest] = path.split(".");
  if (head === "end_years") return String(rest[0] === "first" ? meta.end_years[0] : meta.end_years.at(-1));
  let v = meta[head];
  for (const k of rest) v = v[k];
  return head === "data_through" ? String(v) : format.count(v);
}

function windowValue(spec) {
  const [key, field, endText] = spec.split(" ");
  const { p, n, pop } = win(key, Number(endText));
  switch (field) {
    case "p": return format.count(p);
    case "n": return format.count(n);
    case "pop": return format.count(pop);
    case "gap": return format.count(gap(p, n));
    case "gap1k": return gapPer1k(p, n, pop).toFixed(1);
    case "ratio": return ratio(p, n).toFixed(2);
    default: throw new Error(`unknown field ${field}`);
  }
}

function shareValue(spec) {
  const [view, endText, k] = spec.split(" ");
  const end = Number(endText);
  const counts = [0, 0, 0, 0, 0];
  let total = 0;
  for (const [key, place] of Object.entries(places)) {
    if (place.kind !== "county" || !available(place, end) || !windows.places[key]) continue;
    const { p, n, pop } = win(key, end);
    const g = gapPer1k(p, n, pop);
    if (g === null || !Number.isFinite(g)) continue;
    total += 1;
    counts[view === "gap" ? classOf(g, meta.classes.gap) : rateClassOf(ratePer1k(p, pop), meta.classes.rate)] += 1;
  }
  return ((counts[Number(k)] / total) * 100).toFixed(1);
}

function countValue(spec) {
  const [what, endText] = spec.split(" ");
  const all = Object.entries(places);
  if (what === "large-metro") {
    const end = Number(endText);
    return format.count(all.filter(([k, p]) => p.kind === "metro" && windows.places[k] && win(k, end).pop >= 500_000).length);
  }
  return format.count(all.filter(([, p]) => p.kind === what).length);
}

test("the page marks live figures", () => {
  for (const attr of ["data-meta", "data-window", "data-share", "data-count"]) {
    assert.ok(marks(attr).length > 0, `no ${attr} marks`);
  }
});

test("every data-meta figure matches meta.json", () => {
  for (const { spec, shown } of marks("data-meta")) assert.equal(shown, metaValue(spec), spec);
});

test("every data-window figure matches windows.json", () => {
  for (const { spec, shown } of marks("data-window")) assert.equal(shown, windowValue(spec), spec);
});

test("every class share matches the data", () => {
  for (const { spec, shown } of marks("data-share")) assert.equal(shown, shareValue(spec), spec);
});

test("every place count matches places.json", () => {
  for (const { spec, shown } of marks("data-count")) assert.equal(shown, countValue(spec), spec);
});

test("the citation examples match cite.line", () => {
  const page = text(html);
  for (const [key, end, view] of [["48453", 2024, "gap"], ["m12420", 2024, "rate"], ["us", 2025, "gap"]]) {
    const expected = cite.line({ key, name: headingName(places[key]), end, view });
    assert.ok(page.includes(expected), expected);
  }
});

test("the worked sentences match the rules", () => {
  const page = text(html);
  const end = 2024;
  const cuts = meta.classes.gap;
  for (const key of ["48453", "54047"]) {
    const { p, n, pop } = win(key, end);
    const popStart = win(key, end - 5).pop;
    const headline = rules.placeHeadline({ name: sentenceName(places[key]), p, n, pop, end, cuts, popStart });
    assert.ok(page.includes(headline), headline);
  }
  const t = win("48453", end);
  const r = rank("48453", rankValues(windows, places, end, "county"));
  const total = Object.values(places).filter((p) => p.kind === "county").length;
  const sentence = rules.rankSentence({ gapPer1k: gapPer1k(t.p, t.n, t.pop), ...r, kind: "county", total });
  assert.ok(page.includes(sentence), sentence);

  const u = win("us", end);
  assert.ok(page.includes(`"${rules.millionsOrHomes(u.p)}"`), "national millions example");
  assert.ok(page.includes(`"about ${rules.aboutHomes(gap(u.p, u.n))}"`), "national about example");
});

test("the page names the author and not the firm", () => {
  assert.ok(html.includes("Justin C Gohn CRE MAI"));
  assert.ok(!/the firm/i.test(html));
});

test("the page uses no em dashes and no Y-5 to Y window label", () => {
  assert.ok(!html.includes("\u2014"));
  assert.ok(!/\b\d{4} to \d{4}\b/.test(text(html)) || [...text(html).matchAll(/\b(\d{4}) to (\d{4})\b/g)].every(
    (m) => Number(m[2]) - Number(m[1]) !== 5,
  ), "a window span covers six years");
});
