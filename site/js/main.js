// Page start. Loads the data, draws the map, writes the national lede, wires
// the search and the ranked lists, fills the footer date, the map source line
// and the citation.
// Selecting a county or metro opens the place detail below the map.
// The address keeps the place, the window and the view (state.js). A new
// place pushes a history entry so Back walks through places; a new year or
// view replaces the current entry.

import * as data from "./data.js";
import * as cite from "./cite.js";
import * as format from "./format.js";
import * as rules from "./rules.js";
import * as landing from "./landing.js";
import * as detail from "./detail.js";
import * as state from "./state.js";
import { createMap } from "./map.js";

const $ = (id) => document.getElementById(id);

async function start() {
  const status = $("load-status");
  try {
    const [{ meta, places, windows }, topo] = await Promise.all([data.load(), data.shapes()]);
    const through = meta.data_through || {};
    $("data-date").textContent =
      `Data generated ${format.longDate(meta.generated)}. Permits through ${through.bps}. Population through ${through.popest}. Household size through ${through.acs}.`;
    const initial = state.read(location, meta, places);
    let end = initial.end;
    let view = initial.view;
    let map = null;

    let selected = null;
    const detailEl = $("detail");
    const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    // One selection path for a map click, a search pick, a list row and a
    // link inside the detail. A county is marked and its metro outlined, a
    // metro is outlined, and the detail opens below the map. The nation
    // clears the selection.
    // how.history is "push" for a reader's pick, "none" on load and on Back.
    // how.focus moves focus to the detail heading; only a reader's pick does.
    function select(key, how = { history: "push", focus: true }) {
      const place = places[key];
      if (!place || !map) return;
      if (place.kind !== "county" && place.kind !== "metro") {
        clearSelection(how);
        return;
      }
      hideLinkNote();
      if (place.kind === "metro") {
        map.highlight(null);
        map.outlineMetro(place.counties || null);
      } else {
        map.highlight(key);
        const metro = place.metro;
        map.outlineMetro(metro && places[metro] ? places[metro].counties : null);
      }
      selected = key;
      detail.render(detailEl, key, detailContext());
      updateCite();
      if (how.history === "push") pushUrl();
      detailEl.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
      const heading = detail.heading(detailEl);
      if (heading && how.focus) heading.focus({ preventScroll: true });
    }

    function clearSelection(how = { history: "push", focus: true }) {
      const had = selected !== null;
      hideLinkNote();
      selected = null;
      if (map) {
        map.highlight(null);
        map.outlineMetro(null);
      }
      detail.clear(detailEl);
      updateCite();
      if (how.history === "push") pushUrl();
      if (had) {
        $("map-title").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
        if (how.focus) $("search-input").focus({ preventScroll: true });
      }
    }

    // detail.js calls these with one argument, so wrap them: a link inside
    // the detail is a reader's pick.
    function detailContext() {
      return { meta, places, windows, end, onSelect: (k) => select(k), onClear: () => clearSelection() };
    }

    function updateCite() {
      const key = selected || "us";
      $("cite-text").textContent = cite.line({ key, name: detail.headingName(places[key]), end, view });
    }

    // ---------- Address ----------
    function query() {
      return state.write({ key: selected, end, view }, meta);
    }

    function pushUrl() {
      const q = query();
      if (q !== location.search || location.hash) history.pushState(null, "", location.pathname + q);
    }

    function replaceUrl() {
      const q = query();
      if (q !== location.search) history.replaceState(null, "", location.pathname + q + location.hash);
    }

    function hideLinkNote() {
      $("link-note").textContent = "";
    }

    // Back and Forward: read the address and draw it without a new entry.
    function applyAddress() {
      const s = state.read(location, meta, places);
      if (s.view !== view) {
        view = s.view;
        map.setView(view);
      }
      if (s.end !== end) {
        end = s.end;
        map.setYear(end);
        renderWindow();
      }
      if (s.key) {
        if (s.key !== selected) select(s.key, { history: "none", focus: false });
      } else if (selected) {
        clearSelection({ history: "none", focus: false });
      }
      updateCite();
    }

    function renderWindow() {
      $("lede").textContent = rules.nationalLede({ ...data.windowFor(windows, "us", end), end, cuts: meta.classes.gap });
      const note = rules.householdSizeNote({ end, acs: (meta.data_through || {}).acs });
      $("window-note").textContent = note;
      $("window-note").hidden = !note;
      landing.render($("lists"), { windows, places, meta, end, onSelect: select });
      if (selected) detail.render(detailEl, selected, detailContext());
      updateCite();
    }

    map = createMap($("map"), {
      topo,
      windows,
      meta,
      places,
      year: end,
      defaultYear: state.defaultEnd(meta),
      viewButtons: { gap: $("view-gap"), rate: $("view-rate") },
      titleEl: $("map-title"),
      onSelect: (k) => select(k),
      // Once per year step, including each step of Play. Replace only.
      onYear(y) {
        end = y;
        renderWindow();
        replaceUrl();
      },
      onView(v) {
        view = v;
        updateCite();
        replaceUrl();
      },
    });
    landing.mountSearch($("search-input"), { places, windows, onSelect: (k) => select(k) });
    $("search-input").addEventListener("input", hideLinkNote);

    // The address on load. Old and bad links become the canonical form.
    if (view !== "gap") map.setView(view);
    const canonical = state.canonical(location, meta, places);
    const oldHash = location.hash.startsWith("#fips=");
    if (canonical !== location.search || oldHash) {
      history.replaceState(null, "", location.pathname + canonical + (oldHash ? "" : location.hash));
    }
    if (initial.badPlace) {
      // The region is already in the page and empty. Filling it a tick later
      // lets screen readers announce the change.
      setTimeout(() => {
        $("link-note").textContent = "That link names a place we do not have. Showing the United States.";
      }, 100);
    }
    renderWindow();
    if (initial.key) select(initial.key, { history: "none", focus: false });
    addEventListener("popstate", applyAddress);
    cite.fillSourceLine($("map-source"), meta, ["bps", "popest", "acs", "decennial", "shapes"]);
    cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
    status.textContent = "";
  } catch (err) {
    status.textContent = `The data did not load. Reload the page to try again. (${err.message})`;
  }
}

start();
