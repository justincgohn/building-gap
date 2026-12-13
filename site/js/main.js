// Page start. Loads the data, draws the map, writes the national lede, wires
// the search and the ranked lists, fills the footer date, the map source line
// and the citation.
// Selecting a county or metro opens the place detail below the map.
// Task 10 adds URL state.

import * as data from "./data.js";
import * as cite from "./cite.js";
import * as format from "./format.js";
import * as rules from "./rules.js";
import * as landing from "./landing.js";
import * as detail from "./detail.js";
import { createMap } from "./map.js";

const $ = (id) => document.getElementById(id);

async function start() {
  const status = $("load-status");
  try {
    const [{ meta, places, windows }, topo] = await Promise.all([data.load(), data.shapes()]);
    const through = meta.data_through || {};
    $("data-date").textContent =
      `Data generated ${format.longDate(meta.generated)}. Permits and population through ${through.bps}.`;
    let end = meta.end_years[meta.end_years.length - 1];
    let map = null;

    let selected = null;
    const detailEl = $("detail");
    const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

    // One selection path for a map click, a search pick, a list row and a
    // link inside the detail. A county is marked and its metro outlined, a
    // metro is outlined, and the detail opens below the map. The nation
    // clears the selection.
    function select(key) {
      const place = places[key];
      if (!place || !map) return;
      if (place.kind !== "county" && place.kind !== "metro") {
        clearSelection();
        return;
      }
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
      detailEl.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
      const heading = detail.heading(detailEl);
      if (heading) heading.focus({ preventScroll: true });
    }

    function clearSelection() {
      const had = selected !== null;
      selected = null;
      if (map) {
        map.highlight(null);
        map.outlineMetro(null);
      }
      detail.clear(detailEl);
      updateCite();
      if (had) {
        $("map-title").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
        $("search-input").focus({ preventScroll: true });
      }
    }

    function detailContext() {
      return { meta, places, windows, end, onSelect: select, onClear: clearSelection };
    }

    function updateCite() {
      const key = selected || "us";
      $("cite-text").textContent = cite.line({ key, name: places[key].name, end, view: "gap" });
    }

    function renderWindow() {
      $("lede").textContent = rules.nationalLede({ ...data.windowFor(windows, "us", end), end, cuts: meta.classes.gap });
      landing.render($("lists"), { windows, places, meta, end, onSelect: select });
      if (selected) detail.render(detailEl, selected, detailContext());
      updateCite();
    }

    map = createMap($("map"), {
      topo,
      windows,
      meta,
      places,
      viewButtons: { gap: $("view-gap"), rate: $("view-rate") },
      titleEl: $("map-title"),
      onSelect: select,
      onYear(y) {
        end = y;
        renderWindow();
      },
    });
    landing.mountSearch($("search-input"), { places, windows, onSelect: select });
    renderWindow();
    cite.fillSourceLine($("map-source"), meta, ["bps", "popest", "acs", "decennial"]);
    cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
    status.textContent = "";
  } catch (err) {
    status.textContent = `The data did not load. Reload the page to try again. (${err.message})`;
  }
}

start();
