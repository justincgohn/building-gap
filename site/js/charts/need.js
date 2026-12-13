// Permits against need: one point per window end year, rolling five-year
// homes permitted and homes needed as two lines, the area between them brick
// where the place fell behind and slate where it built ahead. The 2006 to
// 2011 crash is a shaded band; the selected window is marked.
// D3 is a global from vendor/. Pure helpers are tested in tests/charts.test.mjs.

import { windowFor } from "../data.js";
import { windowSpan } from "../format.js";
import { motionMs, observeResize, homesTick, textWidth, spreadLabels, chartSvg } from "./common.js";

export const FIRST_END = 2005;
export const CRASH = { from: 2006, to: 2011, label: "2006 to 2011: housing crash" };

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// [{end, p, n}] for every end year from 2005, null where not available,
// including end years before the place's unavailable_before.
export function needRows(windows, places, key) {
  const place = places[key] || {};
  return windows.end_years
    .filter((y) => y >= FIRST_END)
    .map((end) => {
      if (place.unavailable_before != null && place.unavailable_before > end) return { end, p: null, n: null };
      const { p, n } = windowFor(windows, key, end);
      return { end, p, n };
    });
}

const sideOf = (d) => (d > 0 ? "ahead" : d < 0 ? "behind" : null);

// The area between the lines as runs of one sign. Each run is
// {sign: "ahead" | "behind", points: [{x, p, n}]}. A run ends where the lines
// cross (at the interpolated crossing) or at a missing point. Only adjacent
// rows with both figures are joined.
export function gapSegments(rows) {
  const pieces = [];
  for (let i = 0; i + 1 < rows.length; i += 1) {
    const a = rows[i];
    const b = rows[i + 1];
    if (!isNum(a.p) || !isNum(a.n) || !isNum(b.p) || !isNum(b.n)) continue;
    const pa = { x: a.end, p: a.p, n: a.n };
    const pb = { x: b.end, p: b.p, n: b.n };
    const da = a.p - a.n;
    const db = b.p - b.n;
    if (da * db < 0) {
      const t = da / (da - db);
      const c = { x: a.end + t * (b.end - a.end), p: a.p + t * (b.p - a.p), n: 0 };
      c.n = c.p;
      pieces.push({ sign: sideOf(da), points: [pa, c] });
      pieces.push({ sign: sideOf(db), points: [c, pb] });
    } else {
      pieces.push({ sign: sideOf(da) || sideOf(db) || "ahead", points: [pa, pb] });
    }
  }
  const runs = [];
  for (const piece of pieces) {
    const last = runs[runs.length - 1];
    const tail = last && last.points[last.points.length - 1];
    if (last && last.sign === piece.sign && tail.x === piece.points[0].x) last.points.push(piece.points[1]);
    else runs.push({ sign: piece.sign, points: [...piece.points] });
  }
  return runs;
}

/**
 * draw(el, {rows, end, label})
 * rows: needRows output. end: the selected window's end year.
 * label: one sentence for screen readers.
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
  const narrow = width < 520;
  const height = Math.round(Math.max(240, Math.min(360, width * 0.48)));
  const names = narrow ? { p: "Permitted", n: "Needed" } : { p: "Homes permitted", n: "Homes needed" };
  const margin = { top: 36, right: Math.ceil(textWidth(names.p)) + 12, bottom: 26, left: 44 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const years = rows.map((r) => r.end);
  const x = d3.scaleLinear().domain([years[0], years[years.length - 1]]).range([0, plotW]);
  const values = [0];
  for (const r of rows) {
    if (isNum(r.p)) values.push(r.p);
    if (isNum(r.n)) values.push(r.n);
  }
  const [lo, hi] = d3.extent(values);
  const pad = (hi - lo || 1) * 0.06;
  const y = d3.scaleLinear().domain([lo < 0 ? lo - pad : 0, hi + pad]).nice(5).range([plotH, 0]);

  el.setAttribute("role", "img");
  if (opts.label) el.setAttribute("aria-label", opts.label);

  const { svg, first } = chartSvg(el, "need", ["band", "grid", "areas", "zero", "lines", "x axis", "marker", "labels"]);
  svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.select("g.plot").attr("transform", `translate(${margin.left},${margin.top})`);
  const ms = animate && !first ? motionMs() : 0;
  const t = svg.transition().duration(ms).ease(d3.easeCubicOut);

  // Crash band, labeled above the plot.
  const band = g.select("g.band");
  const bx0 = x(Math.max(CRASH.from, years[0]));
  const bx1 = x(Math.min(CRASH.to, years[years.length - 1]));
  band.selectAll("rect").data(bx1 > bx0 ? [0] : []).join("rect")
    .attr("class", "need-crash").attr("x", bx0).attr("width", bx1 - bx0).attr("y", 0).attr("height", plotH);
  band.selectAll("text").data(bx1 > bx0 ? [CRASH.label] : []).join("text")
    .attr("class", "note").attr("x", bx0).attr("y", -22).text((d) => d);

  // Gridlines with the y labels at the left.
  const yAxis = d3.axisLeft(y).ticks(Math.max(3, Math.round(plotH / 55))).tickSize(-plotW).tickPadding(6).tickFormat(homesTick);
  g.select("g.grid").call(yAxis).call((sel) => sel.select(".domain").remove());

  const [y0, y1] = y.domain();
  g.select("g.zero").selectAll("line").data(y0 < 0 && y1 > 0 ? [0] : []).join("line")
    .attr("x1", 0).attr("x2", plotW).attr("y1", y(0)).attr("y2", y(0)).attr("class", "need-zero");

  const step = plotW / Math.max(1, years.length - 1) < 9 ? 10 : 5;
  const ticks = years.filter((yr) => yr % step === 0);
  g.select("g.x").attr("transform", `translate(0,${plotH})`)
    .call(d3.axisBottom(x).tickValues(ticks).tickFormat(d3.format("d")).tickSizeOuter(0).tickPadding(6));

  // Area between the lines.
  const area = d3.area().x((q) => x(q.x)).y0((q) => y(q.n)).y1((q) => y(q.p));
  g.select("g.areas").selectAll("path").data(gapSegments(rows)).join("path")
    .attr("class", (d) => `need-area ${d.sign}`)
    .attr("d", (d) => area(d.points));

  const line = (k) => d3.line().defined((r) => isNum(r[k])).x((r) => x(r.end)).y((r) => y(r[k]));
  g.select("g.lines").selectAll("path").data(["n", "p"]).join("path")
    .attr("class", (k) => `need-line ${k}`)
    .attr("d", (k) => line(k)(rows));

  // Selected window: a rule, a dot on each line, the end year above.
  const sel = rows.find((r) => r.end === end);
  const mk = g.select("g.marker");
  const mx = sel ? x(sel.end) : 0;
  mk.selectAll("line").data(sel ? [sel] : []).join("line")
    .attr("class", "need-marker").attr("y1", -4).attr("y2", plotH)
    .transition(t).attr("x1", mx).attr("x2", mx);
  const dots = sel ? ["n", "p"].filter((k) => isNum(sel[k])).map((k) => ({ k, v: sel[k] })) : [];
  mk.selectAll("circle").data(dots, (d) => d.k).join("circle")
    .attr("class", (d) => `need-dot ${d.k}`).attr("r", 3.5)
    .transition(t).attr("cx", mx).attr("cy", (d) => y(d.v));
  const markText = sel ? windowSpan(end) : "";
  const half = textWidth(markText) / 2;
  mk.selectAll("text").data(sel ? [markText] : []).join("text")
    .attr("class", "label-strong").attr("text-anchor", "middle").attr("y", -8).text((d) => d)
    .transition(t).attr("x", Math.min(plotW + margin.right - half, Math.max(half - margin.left, mx)));

  // Direct labels at the right end of each line.
  const last = [...rows].reverse();
  const items = ["p", "n"].map((k) => {
    const r = last.find((q) => isNum(q[k]));
    return r ? { key: k, y: y(r[k]), text: names[k] } : null;
  }).filter(Boolean);
  spreadLabels(items, 14, 4, plotH);
  g.select("g.labels").selectAll("text").data(items, (d) => d.key).join("text")
    .attr("x", plotW + 6).attr("dy", "0.32em")
    .attr("class", (d) => (d.key === "p" ? "label-strong" : "label"))
    .text((d) => d.text)
    .transition(t).attr("y", (d) => d.y);
  if (ms === 0) d3.timerFlush();
}
