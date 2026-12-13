// What got built: homes permitted each year by building type, stacked:
// single-family, then 2 to 4 units, then 5 or more. The selected window's
// five permit years are drawn full strength; the rest are faded.
// D3 is a global from vendor/. Pure helpers are tested in tests/charts.test.mjs.

import { windowSpan } from "../format.js";
import { motionMs, observeResize, homesTick, textWidth, chartSvg } from "./common.js";

export const TYPES = [
  { key: "sf", label: "Single-family" },
  { key: "u24", label: "2 to 4 units" },
  { key: "u5", label: "5 or more units" },
];

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// [{year, sf, u24, u5, total}] for years with all three types reported.
export function builtRows(annual, key) {
  const row = annual && annual.places[key];
  if (!row) return [];
  const out = [];
  annual.years.forEach((year, i) => {
    const sf = row.sf[i];
    const u24 = row.u24[i];
    const u5 = row.u5[i];
    if (isNum(sf) && isNum(u24) && isNum(u5)) out.push({ year, sf, u24, u5, total: sf + u24 + u5 });
  });
  return out;
}

// Totals over the window's permit years (end - 4 to end) that have figures.
export function windowTotals(rows, end) {
  const t = { sf: 0, u24: 0, u5: 0, years: 0 };
  for (const r of rows) {
    if (r.year < end - 4 || r.year > end) continue;
    t.sf += r.sf;
    t.u24 += r.u24;
    t.u5 += r.u5;
    t.years += 1;
  }
  return t;
}

export function stackOf(r) {
  let y = 0;
  return TYPES.map(({ key }) => {
    const seg = { key, y0: y, y1: y + r[key] };
    y = seg.y1;
    return seg;
  });
}

/**
 * draw(el, {rows, end, label})
 * rows: builtRows output. end: the selected window's end year.
 */
export function draw(el, opts, { animate = true } = {}) {
  if (!opts) return;
  const d3 = globalThis.d3;
  el.__chartOpts = opts;
  observeResize(el, () => {
    if (el.__chartOpts) draw(el, el.__chartOpts, { animate: false });
  });

  const { rows, end } = opts;
  const width = Math.max(280, Math.floor(el.clientWidth || 640));
  const height = Math.round(Math.max(200, Math.min(300, width * 0.4)));
  const margin = { top: 24, right: 8, bottom: 26, left: 44 };
  // Room for the last year label, which centers on its bar.
  const lastHalf = Math.ceil(textWidth(String(rows.length ? rows[rows.length - 1].year : "")) / 2);
  margin.right = Math.max(margin.right, lastHalf - Math.floor((width - margin.left) / Math.max(1, rows.length) / 2) + 2);
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const years = rows.map((r) => r.year);
  const x = d3.scaleBand().domain(years).range([0, plotW]).paddingInner(years.length > 20 && plotW < 400 ? 0.15 : 0.25);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.total) || 1]).nice(4).range([plotH, 0]);

  el.setAttribute("role", "img");
  if (opts.label) el.setAttribute("aria-label", opts.label);

  const { svg, first } = chartSvg(el, "built", ["window", "grid", "bars", "x axis", "labels"]);
  svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.select("g.plot").attr("transform", `translate(${margin.left},${margin.top})`);
  const ms = animate && !first ? motionMs() : 0;
  const t = svg.transition().duration(ms).ease(d3.easeCubicOut);

  const inWindow = (yr) => yr >= end - 4 && yr <= end;
  const winYears = years.filter(inWindow);

  // A light band behind the window's years, labeled above.
  const gutter = (x.step() - x.bandwidth()) / 2;
  const wx0 = winYears.length ? Math.max(0, x(winYears[0]) - gutter) : 0;
  const wx1 = winYears.length ? Math.min(plotW, x(winYears[winYears.length - 1]) + x.bandwidth() + gutter) : 0;
  const win = g.select("g.window");
  win.selectAll("rect").data(winYears.length ? [0] : []).join("rect")
    .attr("class", "built-window").attr("y", -18).attr("height", plotH + 18)
    .transition(t).attr("x", wx0).attr("width", wx1 - wx0);
  // Name only the window's years that have figures.
  const wl = winYears.length && winYears[0] > end - 4 ? `${winYears[0]} to ${end}` : windowSpan(end);
  win.selectAll("text").data(winYears.length ? [wl] : []).join("text")
    .attr("class", "label-strong").attr("y", -6)
    .attr("text-anchor", wx1 > plotW - 40 ? "end" : "start")
    .text((d) => d)
    .transition(t).attr("x", wx1 > plotW - 40 ? wx1 - 4 : wx0 + 4);

  const yAxis = d3.axisLeft(y).ticks(4).tickSize(-plotW).tickPadding(6).tickFormat(homesTick);
  g.select("g.grid").call(yAxis).call((sel) => sel.select(".domain").remove());

  const step = plotW / Math.max(1, years.length) < 22 ? 5 : 1;
  const tickYears = years.filter((yr) => yr % (step === 1 && years.length > 12 ? 5 : step) === 0);
  g.select("g.x").attr("transform", `translate(0,${plotH})`)
    .call(d3.axisBottom(x).tickValues(tickYears).tickFormat(d3.format("d")).tickSizeOuter(0).tickPadding(6));

  const cols = g.select("g.bars").selectAll("g.year").data(rows, (r) => r.year).join("g")
    .attr("class", (r) => `year${inWindow(r.year) ? " in-window" : ""}`)
    .attr("transform", (r) => `translate(${x(r.year)},0)`);
  cols.selectAll("rect").data((r) => stackOf(r)).join("rect")
    .attr("class", (s) => `built-bar ${s.key}`)
    .attr("width", x.bandwidth())
    .transition(t)
    .attr("y", (s) => y(s.y1))
    .attr("height", (s) => Math.max(0, y(s.y0) - y(s.y1)));
  if (ms === 0) d3.timerFlush();
}
