// The place detail: what one county or metro permitted against what its
// growth called for, for the selected window. Built in spec 6.4 order:
// headline and rank sentence, key figures, permits against need, what got
// built, where it ranks, a metro's counties, a county's metro, notes.
//
// render(el, key, ctx) draws it. Called again with the same key when the
// window changes, it updates the text and redraws the charts in place.
// Nothing here keeps the selection or writes URLs; links to other places
// call ctx.onSelect(key), the back button calls ctx.onClear().

import * as format from "./format.js";
import * as rules from "./rules.js";
import * as cite from "./cite.js";
import * as data from "./data.js";
import { gapPer1k, isSmall, rank, CLASS_LABELS, classOf } from "./measure.js";
import { h, bar, signed } from "./landing.js";
import * as need from "./charts/need.js";
import * as built from "./charts/built.js";
import * as strip from "./charts/rank.js";

const SOURCES = ["bps", "popest", "acs", "decennial"];
const KIND_WORD = { county: "County", metro: "Metro area" };

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// The name used inside sentences: "Travis County", "The Austin-Round Rock metro".
export function sentenceName(place) {
  if (place.kind !== "metro") return place.name;
  const short = place.short && place.short.length ? place.short.join("-") : place.name.replace(/,\s*[A-Z-]+$/, "");
  return `The ${short} metro`;
}

// The heading: a county carries its state; a metro's name already does.
export function headingName(place) {
  return place.kind === "county" && place.state ? `${place.name}, ${place.state}` : place.name;
}

// Figures for one place and window, honoring unavailable_before.
// off is true when the window has no usable figures.
export function placeFigures(windows, place, key, end) {
  if (place.unavailable_before != null && place.unavailable_before > end) return { p: null, n: null, pop: null, off: true };
  const f = data.windowFor(windows, key, end);
  const off = !isNum(f.p) || !isNum(f.n) || !isNum(f.pop) || f.pop <= 0;
  return { ...f, off };
}

// Population on July 1 of end - 5, from windows when that end year is
// there, else from annual when it has loaded.
function popAt(windows, annual, key, year) {
  const i = windows.end_years.indexOf(year);
  const row = windows.places[key];
  if (i >= 0 && row && isNum(row.pop[i])) return row.pop[i];
  if (annual) {
    const j = annual.years.indexOf(year);
    const a = annual.places[key];
    if (j >= 0 && a && isNum(a.pop[j])) return a.pop[j];
  }
  return null;
}

const rankCache = new Map();
function rankValuesFor(windows, places, end, kind) {
  const id = `${end}:${kind}`;
  if (!rankCache.has(id)) rankCache.set(id, strip.rankValues(windows, places, end, kind));
  return rankCache.get(id);
}

let kindTotals = null;
function totalOf(places, kind) {
  if (!kindTotals) {
    kindTotals = {};
    for (const p of Object.values(places)) kindTotals[p.kind] = (kindTotals[p.kind] || 0) + 1;
  }
  return kindTotals[kind] || 0;
}

// An exact signed count, so the gap adds up with permitted and needed.
function signedCount(x) {
  if (x === 0) return "0";
  return x > 0 ? `+${format.count(x)}` : `-${format.count(-x)}`;
}

function figure(label, value, note) {
  return h(
    "div",
    { class: "figure" },
    h("dt", { text: label }),
    h("dd", {}, h("div", { class: "figure-value num", text: value }), h("div", { class: "figure-note", text: note })),
  );
}

function swatch(cls, text) {
  return h("li", {}, h("span", { class: `key-swatch ${cls}`, "aria-hidden": "true" }), text);
}

function exhibit(id, cls) {
  const title = h("h3", { class: "exhibit-title", id: `${id}-title` });
  const dek = h("p", { class: "dek" });
  const legend = h("ul", { class: "chart-key", "aria-hidden": "true" });
  const chart = h("div", { class: `chart-box ${cls}` });
  const status = h("p", { class: "state-note" });
  status.hidden = true;
  const source = h("p", { class: "source-line" });
  const section = h("section", { class: "detail-exhibit", "aria-labelledby": `${id}-title` }, title, dek, legend, chart, status, source);
  return { section, title, dek, legend, chart, status, source };
}

// ---------- Build once per place ----------

function build(el, key, ctx) {
  const { places, meta } = ctx;
  const place = places[key];
  const back = h("button", { type: "button", class: "button detail-back", text: "Back to the United States" });
  back.addEventListener("click", () => ctx.onClear && ctx.onClear());
  const heading = h("h2", { class: "detail-name", id: "detail-title", tabindex: "-1", text: headingName(place) });
  const head = h(
    "div",
    { class: "detail-head" },
    h("div", {}, h("p", { class: "detail-kicker", text: KIND_WORD[place.kind] || "Place" }), heading),
    back,
  );

  const text = h("div", { class: "detail-text" });
  const figs = h("dl", { class: "figures detail-figures" });
  const figSource = h("p", { class: "source-line detail-figures-source", text: cite.sourceLine(meta, SOURCES) });

  const parent = h("p", { class: "detail-parent" });
  const metro = place.kind === "county" && place.metro && places[place.metro];
  if (metro) {
    const link = h("button", { type: "button", class: "table-place", "data-key": place.metro, text: metro.name });
    link.addEventListener("click", () => ctx.onSelect && ctx.onSelect(place.metro));
    parent.append("Part of the ", link, " metro.");
  } else if (place.kind === "county") {
    parent.textContent = "Not part of a metro.";
  }

  const needX = exhibit("detail-need", "need-box");
  needX.dek.textContent = "Each point is a five-year total: homes permitted, and homes needed for household growth, in the five years ending that year.";
  needX.legend.append(swatch("behind", "Fewer than needed"), swatch("ahead", "More than needed"));
  needX.source.textContent = cite.sourceLine(meta, SOURCES);

  const builtX = exhibit("detail-built", "built-box");
  builtX.dek.textContent = "Homes permitted each year, by size of building. The selected window's five years are shaded.";
  builtX.legend.append(...built.TYPES.map((t) => swatch(`built-${t.key}`, t.label)));
  builtX.source.textContent = cite.sourceLine(meta, ["bps"]);

  const rankX = exhibit("detail-rank", "rank-box");
  rankX.source.textContent = cite.sourceLine(meta, SOURCES);

  const membersX = place.kind === "metro" ? exhibit("detail-members", "members-box") : null;
  if (membersX) {
    membersX.dek.textContent = "Gap: homes permitted minus homes needed, per 1,000 residents. Sorted from furthest behind to furthest ahead.";
    membersX.source.textContent = cite.sourceLine(meta, [...SOURCES, "cbsa"]);
    membersX.chart.className = "table-scroll members-host";
    membersX.chart.addEventListener("click", (event) => {
      const b = event.target.closest(".table-place");
      if (b && ctx.onSelect) ctx.onSelect(b.dataset.key);
    });
  }

  el.replaceChildren(head, text, figs, figSource, ...(parent.childNodes.length ? [parent] : []), needX.section, builtX.section, rankX.section, ...(membersX ? [membersX.section] : []));
  el.setAttribute("aria-labelledby", "detail-title");
  el.classList.add("detail");

  const state = { key, place, heading, text, figs, figSource, needX, builtX, rankX, membersX, annual: null, end: null };
  el.__detail = state;

  data.annual().then(
    (annual) => {
      if (el.__detail !== state) return;
      state.annual = annual;
      update(el, state, state.ctx, { animate: false, builtOnly: true });
    },
    () => {
      if (el.__detail !== state) return;
      builtX.chart.replaceChildren();
      builtX.status.hidden = false;
      builtX.status.textContent = "The yearly permit figures did not load. Reload the page to try again.";
    },
  );
  return state;
}

// ---------- Update for a window ----------

function writeText(state, ctx, f) {
  const { place, key } = state;
  const { places, windows, meta, end } = ctx;
  const name = sentenceName(place);
  const nodes = [];
  if (f.off) {
    const latest = meta.end_years[meta.end_years.length - 1];
    const first = place.unavailable_before != null && place.unavailable_before <= latest ? place.unavailable_before : null;
    nodes.push(h("p", { class: "detail-headline", text: rules.notAvailable({ name: place.name, end, note: place.note, first }) }));
    return nodes;
  }
  const popStart = popAt(windows, state.annual, key, end - 5);
  nodes.push(h("p", { class: "detail-headline", text: rules.placeHeadline({ name, p: f.p, n: f.n, pop: f.pop, end, cuts: meta.classes.gap, popStart }) }));
  const g1k = gapPer1k(f.p, f.n, f.pop);
  if (place.kind === "county" || place.kind === "metro") {
    const values = rankValuesFor(windows, places, end, place.kind);
    const r = rank(key, values);
    const sentence = r ? rules.rankSentence({ gapPer1k: g1k, ...r, kind: place.kind, total: totalOf(places, place.kind) }) : "";
    if (sentence) nodes.push(h("p", { class: "detail-rank", text: sentence }));
  }
  const hh = rules.householdNote({ n: f.n, pop: f.pop, popStart });
  if (hh) nodes.push(h("p", { class: "detail-rank", text: hh }));
  if (isSmall(f.n, f.pop)) {
    const why = f.pop < 10_000
      ? `${place.name} has fewer than 10,000 residents`
      : `homes needed for ${place.name} is under 100 either way`;
    nodes.push(h("p", { class: "state-note detail-small", text: `Small numbers: ${why}, so a few permits move its figures a lot.` }));
  }
  if (place.note) nodes.push(h("p", { class: "state-note detail-place-note", text: place.note }));
  const sizeNote = rules.householdSizeNote({ end, acs: (meta.data_through || {}).acs });
  if (sizeNote) nodes.push(h("p", { class: "state-note detail-size-note", text: sizeNote }));
  return nodes;
}

// The key figures as {label, value, note}, DOM-free. None when off.
// r: the place's rank among its kind, or null.
export function figureItems(f, { end, cuts, r }) {
  if (f.off) return [];
  const span = format.windowSpan(end);
  const g1k = gapPer1k(f.p, f.n, f.pop);
  const items = [
    { label: "Homes permitted", value: format.count(f.p), note: span },
    f.n < 0
      ? { label: "Homes needed", value: "None", note: `Households fell by ${format.count(-f.n)}, ${span}` }
      : { label: "Homes needed", value: format.count(f.n), note: `For household growth, ${span}` },
    { label: "Gap", value: signedCount(f.p - f.n), note: "Permitted minus needed" },
    { label: "Gap per 1,000 residents", value: signed(g1k), note: CLASS_LABELS[classOf(g1k, cuts)] },
  ];
  const ratio = rules.ratioFigure(f.p, f.n);
  if (ratio != null) items.push({ label: "Homes permitted per home needed", value: ratio, note: span });
  if (r) items.push({ label: "Rank, from furthest ahead", value: rules.rankFigure(r), note: "By gap per 1,000" });
  items.push({ label: "Population", value: format.count(f.pop), note: `July 1, ${end}` });
  return items;
}

function writeFigures(state, ctx, f) {
  const { place, key } = state;
  const { windows, places, end, meta } = ctx;
  const r = f.off ? null : rank(key, rankValuesFor(windows, places, end, place.kind));
  // The rank breaks only after its ordinal: "1,447th" over "of 3,142".
  return figureItems(f, { end, cuts: meta.classes.gap, r })
    .map((i) => figure(i.label, i.value.replace(/ of /, " of\u00a0"), i.note));
}

function drawNeed(state, ctx, animate) {
  const { needX, place, key } = state;
  const { windows, places, end } = ctx;
  const rows = need.needRows(windows, places, key);
  const both = rows.filter((r) => isNum(r.p) && isNum(r.n));
  needX.section.hidden = both.length < 2;
  if (both.length < 2) return;
  const name = sentenceName(place);
  needX.title.textContent = rules.needTitle({ name, rows });
  const sel = rows.find((r) => r.end === end);
  const at = sel && isNum(sel.p) && isNum(sel.n)
    ? ` In ${format.windowLabel(end)}, it permitted ${format.homesWithNoun(sel.p)} and needed ${sel.n < 0 ? "none" : format.homes(sel.n)}.`
    : ` Figures are not available for ${format.windowLabel(end)}.`;
  const label = `Line chart of homes permitted and homes needed for ${place.name}, for five-year windows ending ${both[0].end} to ${both[both.length - 1].end}.${at}`;
  need.draw(needX.chart, { rows, end, label }, { animate });
}

function drawBuilt(state, ctx, animate) {
  const { builtX, place, key, annual } = state;
  const { end } = ctx;
  if (!annual) {
    builtX.title.textContent = "What got built";
    builtX.status.hidden = false;
    builtX.status.textContent = "Loading the yearly permit figures.";
    return;
  }
  const rows = built.builtRows(annual, key);
  builtX.section.hidden = rows.length === 0;
  if (!rows.length) return;
  builtX.status.hidden = true;
  const totals = built.windowTotals(rows, end);
  const first = rows.find((r) => r.year >= end - 4 && r.year <= end);
  builtX.title.textContent = totals.years
    ? rules.builtTitle({ end, ...totals, from: first.year })
    : `Yearly permits for ${place.name} are not available for ${format.windowSpan(end)}.`;
  const all = totals.sf + totals.u24 + totals.u5;
  const share = (v) => (all > 0 ? format.percentile((v / all) * 100) : "0%");
  const label = `Stacked bar chart of homes permitted each year in ${place.name}, ${rows[0].year} to ${rows[rows.length - 1].year}, by building type.`
    + (totals.years ? ` In ${format.windowSpan(end)}: single-family ${share(totals.sf)}, 2 to 4 units ${share(totals.u24)}, 5 or more units ${share(totals.u5)}.` : "");
  built.draw(builtX.chart, { rows, end, label }, { animate });
}

function drawRank(state, ctx, f, animate) {
  const { rankX, place, key } = state;
  const { windows, places, end } = ctx;
  const values = rankValuesFor(windows, places, end, place.kind);
  const r = f.off ? null : rank(key, values);
  rankX.section.hidden = !r || r.of < 2;
  if (rankX.section.hidden) return;
  const plural = place.kind === "metro" ? "metros" : "counties";
  rankX.title.textContent = rules.rankTitle({ name: sentenceName(place), rank: r.rank, of: r.of, kind: place.kind });
  rankX.dek.textContent = `Each dot is one of the ${format.count(r.of)} ${plural} with figures for ${format.windowLabel(end)}, placed by gap per 1,000 residents. Behind is left, ahead is right.`;
  const g1k = values.get(key);
  const label = `Strip chart of gap per 1,000 residents for ${format.count(r.of)} ${plural}. ${place.name} is at ${signed(g1k)}, ${format.ordinal(r.rank)} from the furthest ahead.`;
  strip.draw(rankX.chart, { values, key, name: place.kind === "metro" ? (place.short || [place.name])[0] : place.name, label }, { animate });
}

// Rows for a metro's counties, furthest behind first, missing last.
export function memberRows(windows, places, metroKey, end) {
  const metro = places[metroKey];
  const rows = (metro.counties || []).map((k) => {
    const place = places[k] || { name: k };
    const off = place.unavailable_before != null && place.unavailable_before > end;
    const { p, n, pop } = off ? { p: null, n: null, pop: null } : data.windowFor(windows, k, end);
    return { key: k, name: place.name, p, n, pop, gap1k: gapPer1k(p, n, pop) };
  });
  return rows.sort((a, b) => {
    const ma = !isNum(a.gap1k);
    const mb = !isNum(b.gap1k);
    if (ma || mb) return ma && mb ? a.name.localeCompare(b.name) : ma ? 1 : -1;
    return a.gap1k - b.gap1k || a.name.localeCompare(b.name);
  });
}

function drawMembers(state, ctx) {
  const { membersX, key } = state;
  if (!membersX) return;
  const { windows, places, end } = ctx;
  const rows = memberRows(windows, places, key, end);
  const shown = rows.filter((r) => isNum(r.gap1k));
  membersX.section.hidden = rows.length === 0;
  if (!rows.length) return;
  membersX.title.textContent = shown.length
    ? rules.membersTitle({ behind: shown.filter((r) => r.p < r.n).length, of: shown.length })
    : `Figures for this metro's counties are not available for ${format.windowLabel(end)}.`;
  const max = Math.max(1, ...shown.map((r) => Math.abs(r.gap1k)));
  const cell = (v) => (isNum(v) ? format.count(v) : "Not available");
  const head = h(
    "tr",
    {},
    h("th", { scope: "col", text: "County" }),
    h("th", { scope: "col", class: "num", text: "Homes permitted" }),
    h("th", { scope: "col", class: "num", text: "Homes needed" }),
    h("th", { scope: "col", class: "num", text: "Gap per 1,000" }),
    h("th", { scope: "col", class: "num", text: "Population" }),
    h("th", { scope: "col", class: "members-bar-col" }, h("span", { class: "visually-hidden", text: "Gap bar" })),
  );
  const body = rows.map((r) =>
    h(
      "tr",
      {},
      h("th", { scope: "row" }, h("button", { type: "button", class: "table-place", "data-key": r.key, text: `${r.name}, ${(places[r.key] || {}).state || ""}`.replace(/, $/, "") })),
      h("td", { class: "num", text: cell(r.p) }),
      h("td", { class: "num", text: cell(r.n) }),
      h("td", { class: "num", text: signed(r.gap1k) }),
      h("td", { class: "num", text: cell(r.pop) }),
      h("td", { class: "members-bar-col" }, isNum(r.gap1k) ? bar(r.gap1k, max) : ""),
    ),
  );
  const table = h(
    "table",
    { class: "data-table members-table" },
    h("caption", { class: "visually-hidden", text: `Counties in this metro, ${format.windowLabel(end)}, furthest behind first.` }),
    h("thead", {}, head),
    h("tbody", {}, ...body),
  );
  membersX.chart.replaceChildren(table);
}

function update(el, state, ctx, { animate = true, builtOnly = false } = {}) {
  state.ctx = ctx;
  state.end = ctx.end;
  const f = placeFigures(ctx.windows, state.place, state.key, ctx.end);
  // The headline may name a population change only annual can supply.
  state.text.replaceChildren(...writeText(state, ctx, f));
  if (builtOnly) {
    drawBuilt(state, ctx, false);
    return;
  }
  state.figs.hidden = f.off;
  state.figSource.hidden = f.off;
  const items = f.off ? [] : writeFigures(state, ctx, f);
  state.figs.dataset.count = String(items.length);
  state.figs.replaceChildren(...items);
  drawNeed(state, ctx, animate);
  drawBuilt(state, ctx, animate);
  drawRank(state, ctx, f, animate);
  drawMembers(state, ctx);
}

/**
 * render(el, key, {meta, places, windows, end, onSelect, onClear})
 * Returns true when it built a new detail (a new place), false when it
 * updated the open one for a new window.
 */
export function render(el, key, ctx) {
  const place = ctx.places[key];
  if (!place) return false;
  el.hidden = false;
  const open = el.__detail;
  if (open && open.key === key) {
    update(el, open, ctx, { animate: true });
    return false;
  }
  const state = build(el, key, ctx);
  update(el, state, ctx, { animate: false });
  return true;
}

// Close the detail.
export function clear(el) {
  el.__detail = null;
  el.hidden = true;
  el.replaceChildren();
}

// The heading, for moving focus after a new place opens.
export function heading(el) {
  return el.__detail ? el.__detail.heading : null;
}
