// The county map: two views, a year slider with play, a class scale, hover
// labels, click to select, and zoom by buttons or pinch.
//
// Pure helpers (fillFor, rateLabels, gapLabels, valueFor, hoverText,
// scalePosition, sliderRange) are tested in tests/map.test.mjs. createMap
// needs the d3 and topojson globals from vendor/.
//
// Selection state and URLs are not kept here. highlight() and outlineMetro()
// only draw; the page decides what is selected.

import { CLASS_LABELS, classOf, rateClassOf, gapPer1k, ratePer1k } from "./measure.js";
import { per1k, count, windowSpan, windowLabel } from "./format.js";
import { windowFor } from "./data.js";

const W = 975;
const H = 610;
const FIRST_END = 2005;
const PLAY_MS = 900;
const MAX_ZOOM = 8;

function missing(x) {
  return x === null || x === undefined || Number.isNaN(x);
}

// The CSS variable name for a value's class: "--gap-0" to "--gap-4" in the
// gap view, "--rate-0" to "--rate-4" in the rate view, "--na" when missing.
// `cuts` are the gap cut points or the rate breaks, to match the view.
export function fillFor(value, cuts, view) {
  if (missing(value)) return "--na";
  return view === "rate" ? `--rate-${rateClassOf(value, cuts)}` : `--gap-${classOf(value, cuts)}`;
}

// One short label per rate class, from the four breaks. Each class includes
// its lower break: "2 to 7" is 2 or more and under 7.
export function rateLabels(breaks) {
  const [b1, b2, b3, b4] = breaks.map(count);
  return [`Under ${b1}`, `${b1} to ${b2}`, `${b2} to ${b3}`, `${b3} to ${b4}`, `${b4} and up`];
}

// The range of each gap class, from the four cut points.
export function gapLabels(cuts) {
  const [c1, c2, c3, c4] = cuts.map(count);
  return [`Under ${c1}`, `${c1} to ${c2}`, `${c2} to ${c3}`, `${c3} to ${c4}`, `Over ${c4}`];
}

// Gap per 1,000 or rate per 1,000 for one place and window end year, or null.
// A place whose unavailable_before is later than `end` is null whatever the
// data says, so a county split out later is hatched in the early windows.
export function valueFor(windows, places, key, end, view) {
  const place = places[key];
  if (place && place.unavailable_before != null && place.unavailable_before > end) return null;
  const { p, n, pop } = windowFor(windows, key, end);
  return view === "rate" ? ratePer1k(p, pop) : gapPer1k(p, n, pop);
}

// The three lines of the hover label: place with state, value with its unit,
// and the class label. Empty class label when not available.
export function hoverText(place, value, view, cuts) {
  const name = place ? (place.state ? `${place.name}, ${place.state}` : place.name) : "Unknown place";
  if (missing(value)) return { place: name, value: "Not available for this window", label: "" };
  const shown = per1k(value);
  if (view === "rate") {
    return {
      place: name,
      value: `${shown} homes permitted per 1,000 residents`,
      label: rateLabels(cuts)[rateClassOf(value, cuts)],
    };
  }
  const signed = value > 0 && shown !== "0.0" ? `+${shown}` : shown;
  return {
    place: name,
    value: `Gap: ${signed} homes per 1,000 residents`,
    label: CLASS_LABELS[classOf(value, cuts)],
  };
}

// Where a rate sits on a scale of five equal class boxes, 0 to 1. Linear
// within its class. The top class runs from the last break to the last break
// plus the width of the class below it, then stops at the end.
export function scalePosition(value, breaks) {
  if (missing(value)) return null;
  const last = breaks[breaks.length - 1];
  const bounds = [0, ...breaks, last + (last - breaks[breaks.length - 2])];
  const k = rateClassOf(Math.max(0, value), breaks);
  const lo = bounds[k];
  const hi = bounds[k + 1];
  const within = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  return (k + within) / 5;
}

// Plain words for the svg's aria-label: how many counties fall in each class.
export function classSummary(counts, view, cuts) {
  if (view === "rate") {
    return rateLabels(cuts)
      .map((n, i) => (i === 0 ? `${count(counts[i])} ${n.toLowerCase()} per 1,000` : `${count(counts[i])} at ${n}`))
      .join(", ");
  }
  return CLASS_LABELS.map((n, i) => `${count(counts[i])} ${n.toLowerCase()}`).join(", ");
}

// Slider limits: 2005 to the latest window end year in meta.
export function sliderRange(meta) {
  const ends = meta.end_years;
  return { min: Math.max(FIRST_END, ends[0]), max: ends[ends.length - 1] };
}

// ---------- DOM ----------

const reduceMotion = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
function motionMs() {
  return reduceMotion && reduceMotion.matches ? 0 : 250;
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

const TITLES = {
  gap: "Homes permitted against homes needed, by county",
  rate: "Homes permitted per 1,000 residents, by county",
};

const SCALE_TITLES = {
  gap: "Gap: homes permitted minus homes needed, per 1,000 residents",
  rate: "Homes permitted in the five years, per 1,000 residents",
};

let instance = 0;

// Draw the map in `el`. Options:
//   topo, windows, meta, places    the data files
//   viewButtons {gap, rate}        an existing two-button control (optional;
//                                  the map makes one if left out)
//   titleEl                        exhibit title to keep in step with the view
//   onSelect(key)                  a county was clicked or tapped
//   onHover(key|null)              the pointer entered or left a county
//   year, defaultYear              the window drawn first and the default window
//                                  (both optional; the latest end year if left out)
//   onYear(y), onView(v)           the reader moved the slider or switched view
// Returns {setYear, setView, highlight, outlineMetro}.
export function createMap(el, opts) {
  const { d3, topojson } = globalThis;
  const { topo, windows, meta, places = {} } = opts;
  const range = sliderRange(meta);
  const ends = meta.end_years.filter((y) => y >= range.min);
  const id = `bg-map-${++instance}`;
  // The window drawn first (opts.year) and the default window (opts.defaultYear),
  // each the latest end year when left out or not on the slider.
  const onSlider = (y) => (ends.includes(y) ? y : range.max);
  const defaultYear = onSlider(opts.defaultYear);
  let year = onSlider(opts.year ?? defaultYear);
  let view = "gap";
  let timer = null;

  const cutsFor = (v) => (v === "rate" ? meta.classes.rate : meta.classes.gap);

  // Shapes, projected once into a fixed 975 by 610 frame.
  const counties = topojson.feature(topo, topo.objects.counties).features;
  const byId = new Map(counties.map((f) => [String(f.id), f]));
  const geomById = new Map(topo.objects.counties.geometries.map((g) => [String(g.id), g]));
  const projection = d3.geoAlbersUsa().fitSize([W, H], { type: "FeatureCollection", features: counties });
  const path = d3.geoPath(projection);

  // ---------- Layout ----------
  const box = h("div", { class: "map-box" });
  const label = h("div", { class: "map-label", "aria-hidden": "true" });
  label.hidden = true;

  const zoomIn = h("button", { type: "button", class: "map-zoom-button", "aria-label": "Zoom in", text: "+" });
  const zoomOut = h("button", { type: "button", class: "map-zoom-button", "aria-label": "Zoom out", text: "−" });
  const zoomReset = h("button", { type: "button", class: "map-zoom-button map-zoom-reset", text: "Reset" });
  zoomReset.setAttribute("aria-label", "Reset zoom");
  const zoomBar = h("div", { class: "map-zoom no-print", role: "group", "aria-label": "Map zoom" }, zoomIn, zoomOut, zoomReset);

  const play = h("button", { type: "button", class: "button map-play no-print", text: "Play" });
  play.setAttribute("aria-label", "Play the years");
  const sliderId = `${id}-year`;
  const slider = h("input", {
    type: "range",
    id: sliderId,
    class: "map-slider",
    min: String(range.min),
    max: String(range.max),
    step: "1",
  });
  slider.value = String(year);
  const yearOut = h("output", { class: "map-year", for: sliderId });
  const spanOut = h("span", { class: "map-span" });
  const time = h(
    "div",
    { class: "map-time" },
    play,
    h("label", { class: "field-label map-slider-label", for: sliderId, text: "Window ending" }),
    h("span", { class: "map-range-end", "aria-hidden": "true", text: String(range.min) }),
    slider,
    h("span", { class: "map-range-end", "aria-hidden": "true", text: String(range.max) }),
    h("span", { class: "map-readout" }, yearOut, spanOut),
  );

  const scaleTitle = h("p", { class: "map-scale-title" });
  const classList = h("ol", { class: "map-classes" });
  const marker = h("div", { class: "map-marker", "aria-hidden": "true" }, h("span", { class: "map-marker-text" }));
  const classWrap = h("div", { class: "map-classes-wrap" }, marker, classList);
  const naKey = h(
    "div",
    { class: "map-na-key" },
    h("span", { class: "swatch na", "aria-hidden": "true" }),
    "Not available",
  );
  const scale = h("div", { class: "map-scale" }, scaleTitle, h("div", { class: "map-scale-row" }, classWrap, naKey));

  const stage = h("div", { class: "map-stage" }, box);
  el.replaceChildren(stage, time, scale);

  // ---------- View control ----------
  let buttons = opts.viewButtons;
  if (!buttons) {
    const gapB = h("button", { type: "button", class: "toggle-button", text: "Gap vs growth" });
    const rateB = h("button", { type: "button", class: "toggle-button", text: "Permits per 1,000" });
    el.prepend(h("div", { class: "toggle", role: "group", "aria-label": "Map view" }, gapB, rateB));
    buttons = { gap: gapB, rate: rateB };
  }
  for (const v of ["gap", "rate"]) {
    buttons[v].addEventListener("click", () => {
      if (view === v) return;
      setView(v);
      if (opts.onView) opts.onView(v);
    });
  }

  // ---------- SVG ----------
  const svg = d3
    .select(box)
    .append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("role", "img");

  const pattern = svg
    .append("defs")
    .append("pattern")
    .attr("id", `${id}-hatch`)
    .attr("patternUnits", "userSpaceOnUse")
    .attr("patternTransform", "rotate(45)");
  const hatchBg = pattern.append("rect").attr("class", "map-hatch-bg");
  const hatchLine = pattern.append("line").attr("class", "map-hatch-line");
  const hatchUrl = `url(#${id}-hatch)`;

  const g = svg.append("g");
  const countyPaths = g
    .append("g")
    .attr("class", "map-counties")
    .selectAll("path")
    .data(counties)
    .join("path")
    .attr("class", "map-county")
    .attr("d", path);

  g.append("path")
    .attr("class", "map-states")
    .attr("d", path(topojson.mesh(topo, topo.objects.states, (a, b) => a !== b)));
  g.append("path")
    .attr("class", "map-nation")
    .attr("d", path(topojson.mesh(topo, topo.objects.states, (a, b) => a === b)));

  const metroPath = g.append("path").attr("class", "map-metro-outline");
  const selectPath = g.append("path").attr("class", "map-selected");
  const hoverPath = g.append("path").attr("class", "map-hover");

  // ---------- Hatch at screen scale ----------
  // The pattern lives in map units, so it is resized to keep about 5 screen
  // pixels between lines at any width and zoom.
  let zoomK = 1;
  function updateHatch() {
    const px = box.clientWidth / W || 1;
    const u = 1 / (px * zoomK);
    const size = 5 * u;
    pattern.attr("width", size).attr("height", size);
    hatchBg.attr("width", size).attr("height", size);
    hatchLine
      .attr("x1", size / 2)
      .attr("x2", size / 2)
      .attr("y1", 0)
      .attr("y2", size)
      .attr("stroke-width", 1.1 * u);
  }
  const resizer = typeof ResizeObserver === "function" ? new ResizeObserver(updateHatch) : null;
  if (resizer) resizer.observe(box);

  // ---------- Fill ----------
  const nation = () => windowFor(windows, "us", year);

  function render() {
    const cuts = cutsFor(view);
    const counts = [0, 0, 0, 0, 0];
    let na = 0;
    countyPaths.each(function (f) {
      const v = valueFor(windows, places, String(f.id), year, view);
      const fill = fillFor(v, cuts, view);
      this.setAttribute("class", `map-county ${fill.slice(2)}`);
      this.style.fill = fill === "--na" ? hatchUrl : "";
      if (fill === "--na") na += 1;
      else counts[Number(fill.slice(-1))] += 1;
    });

    svg.attr(
      "aria-label",
      `Map of ${count(counties.length)} counties, ${windowLabel(year)}. ${classSummary(counts, view, cuts)}. ${count(na)} not available.`,
    );

    yearOut.textContent = String(year);
    spanOut.textContent = `Permit years ${windowSpan(year)}`;
    slider.value = String(year);
    slider.setAttribute("aria-valuetext", windowLabel(year));
    renderScale();
    if (hovered) showLabel(hovered, lastPoint);
  }

  function renderScale() {
    const cuts = cutsFor(view);
    scaleTitle.textContent = SCALE_TITLES[view];
    const ranges = view === "rate" ? rateLabels(cuts) : gapLabels(cuts);
    classList.replaceChildren(
      ...ranges.map((r, i) => {
        const bar = h("span", { class: "map-class-bar", "aria-hidden": "true" });
        bar.style.background = `var(--${view}-${i})`;
        const li = h("li", { class: "map-class" }, bar);
        if (view === "gap") li.append(h("span", { class: "map-class-name", text: CLASS_LABELS[i] }));
        li.append(h("span", { class: view === "gap" ? "map-class-range" : "map-class-name", text: r }));
        return li;
      }),
    );
    if (view === "rate") {
      const { p, pop } = nation();
      const us = ratePer1k(p, pop);
      const pos = scalePosition(us, cuts);
      marker.hidden = pos === null;
      classWrap.classList.toggle("has-marker", pos !== null);
      if (pos !== null) {
        marker.style.left = `${pos * 100}%`;
        marker.classList.toggle("flip", pos > 0.7);
        marker.firstChild.textContent = `U.S. ${per1k(us)}`;
        classList.setAttribute("aria-label", `${SCALE_TITLES.rate}. The U.S. figure is ${per1k(us)}.`);
      }
    } else {
      marker.hidden = true;
      classWrap.classList.remove("has-marker");
      classList.setAttribute("aria-label", SCALE_TITLES.gap);
    }
  }

  // ---------- Hover and select ----------
  let hovered = null;
  let lastPoint = [0, 0];

  function showLabel(f, [x, y]) {
    const key = String(f.id);
    const t = hoverText(places[key], valueFor(windows, places, key, year, view), view, cutsFor(view));
    label.replaceChildren(
      h("strong", { class: "map-label-place", text: t.place }),
      h("span", { text: t.value }),
      ...(t.label ? [h("span", { class: "map-label-class", text: t.label })] : []),
    );
    label.hidden = false;
    const bw = box.clientWidth;
    const lw = label.offsetWidth;
    const lh = label.offsetHeight;
    let left = x + 14;
    if (left + lw > bw) left = Math.max(0, x - 14 - lw);
    let top = y - lh - 10;
    if (top < 0) top = y + 16;
    label.style.left = `${left}px`;
    label.style.top = `${top}px`;
  }

  function pointIn(event) {
    const r = box.getBoundingClientRect();
    return [event.clientX - r.left, event.clientY - r.top];
  }

  function enter(event, f) {
    if (hovered !== f) {
      hovered = f;
      hoverPath.attr("d", path(f));
      if (opts.onHover) opts.onHover(String(f.id));
    }
    lastPoint = pointIn(event);
    showLabel(f, lastPoint);
  }

  function leave() {
    if (!hovered) return;
    hovered = null;
    hoverPath.attr("d", null);
    label.hidden = true;
    if (opts.onHover) opts.onHover(null);
  }

  // Mouse and pen show the label on hover. Touch fires pointerenter just
  // before pointerdown, so touch is handled in pointerdown alone: a tap opens
  // the label and a second tap on the same county closes it.
  countyPaths
    .on("pointerenter", (event, f) => {
      if (event.pointerType !== "touch") enter(event, f);
    })
    .on("pointermove", (event, f) => {
      lastPoint = pointIn(event);
      if (hovered === f) showLabel(f, lastPoint);
    })
    .on("pointerdown", (event, f) => {
      if (event.pointerType !== "touch") return;
      if (hovered === f && !label.hidden) leave();
      else enter(event, f);
    })
    .on("pointerleave", (event) => {
      if (event.pointerType === "mouse") leave();
    })
    .on("click", (event, f) => {
      if (opts.onSelect) opts.onSelect(String(f.id));
    });
  box.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") leave();
  });
  // A tap anywhere outside a county closes the label.
  const tapOutside = (event) => {
    if (event.pointerType !== "touch") return;
    if (!(event.target instanceof Element) || !event.target.closest(".map-county")) leave();
  };
  document.addEventListener("pointerdown", tapOutside);
  // A touch that turns into a page scroll or a pinch is cancelled: close the label.
  box.addEventListener("pointercancel", (event) => {
    if (event.pointerType === "touch") leave();
  });

  // ---------- Zoom ----------
  // Buttons and pinch only. The scroll wheel, double click and double tap are
  // left to the page. Every touchstart reaches d3-zoom, because a pinch starts
  // as two separate touchstarts and d3 must see the first finger. At full view
  // a one-finger touchmove is stopped before d3 sees it, so d3 never cancels
  // it and the page scrolls (CSS touch-action is pan-x pan-y there).
  const zoom = d3
    .zoom()
    .scaleExtent([1, MAX_ZOOM])
    .extent([
      [0, 0],
      [W, H],
    ])
    .translateExtent([
      [0, 0],
      [W, H],
    ])
    .filter((event) => {
      if (event.type === "wheel" || event.type === "dblclick") return false;
      return !event.ctrlKey && !event.button;
    })
    .on("zoom", (event) => {
      zoomK = event.transform.k;
      g.attr("transform", event.transform);
      if (event.sourceEvent && event.sourceEvent.type === "touchmove") leave();
      box.classList.toggle("is-zoomed", zoomK > 1);
      updateHatch();
    });
  svg.call(zoom).on("dblclick.zoom", null);
  box.addEventListener(
    "touchmove",
    (event) => {
      if (zoomK <= 1 && event.touches.length < 2) event.stopPropagation();
    },
    { capture: true, passive: true },
  );

  const zoomBy = (factor) => svg.transition().duration(motionMs()).call(zoom.scaleBy, factor);
  zoomIn.addEventListener("click", () => zoomBy(1.6));
  zoomOut.addEventListener("click", () => zoomBy(1 / 1.6));
  zoomReset.addEventListener("click", () => svg.transition().duration(motionMs()).call(zoom.transform, d3.zoomIdentity));
  box.append(label);
  stage.append(zoomBar);

  // ---------- Years ----------
  function nearestEnd(y) {
    const n = Number(y);
    if (!Number.isFinite(n)) return range.max;
    return ends.reduce((best, e) => (Math.abs(e - n) < Math.abs(best - n) ? e : best), ends[ends.length - 1]);
  }

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    play.textContent = "Play";
    play.setAttribute("aria-label", "Play the years");
  }

  function step() {
    const i = ends.indexOf(year);
    if (i < 0 || i >= ends.length - 1) {
      stop();
      return;
    }
    year = ends[i + 1];
    render();
    if (opts.onYear) opts.onYear(year);
    if (year === range.max) stop();
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      stop();
      return;
    }
    // From the default window or later there is at most a step or two left,
    // so Play starts over from the first window.
    if (year >= Math.min(range.max, defaultYear)) {
      year = range.min;
      render();
      if (opts.onYear) opts.onYear(year);
    }
    play.textContent = "Pause";
    play.setAttribute("aria-label", "Pause");
    timer = setInterval(step, PLAY_MS);
  });

  slider.addEventListener("input", () => {
    stop();
    const y = nearestEnd(slider.value);
    if (y === year) return;
    year = y;
    render();
    if (opts.onYear) opts.onYear(year);
  });

  // ---------- Public ----------
  function setYear(y) {
    stop();
    year = nearestEnd(y);
    render();
  }

  function setView(v) {
    view = v === "rate" ? "rate" : "gap";
    for (const k of ["gap", "rate"]) buttons[k].setAttribute("aria-pressed", String(k === view));
    if (opts.titleEl) opts.titleEl.textContent = TITLES[view];
    render();
  }

  function highlight(key) {
    const f = key == null ? null : byId.get(String(key));
    selectPath.attr("d", f ? path(f) : null);
  }

  function outlineMetro(keys) {
    const geoms = (keys || []).map((k) => geomById.get(String(k))).filter(Boolean);
    metroPath.attr("d", geoms.length ? path(topojson.merge(topo, geoms)) : null);
  }

  setView("gap");
  updateHatch();
  // Stops play and removes the observers and listeners that outlive el.
  function destroy() {
    stop();
    if (resizer) resizer.disconnect();
    document.removeEventListener("pointerdown", tapOutside);
  }

  return { setYear, setView, highlight, outlineMetro, destroy };
}
