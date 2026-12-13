// Page start. Loads the data, draws the map, writes the national lede, wires
// the search and the ranked lists, fills the footer date, the map source line
// and the citation.
// Tasks 9 and 10 add the detail and URL state.

import * as data from "./data.js";
import * as cite from "./cite.js";
import * as format from "./format.js";
import * as rules from "./rules.js";
import * as landing from "./landing.js";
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

    // One selection path for a map click, a search pick and a list row.
    // Until Task 9 and 10 own selection, it only draws on the map: a county is
    // marked and its metro outlined, a metro is outlined, the nation clears both.
    function select(key) {
      const place = places[key];
      if (!place || !map) return;
      if (place.kind === "metro") {
        map.highlight(null);
        map.outlineMetro(place.counties || null);
      } else if (place.kind === "county") {
        map.highlight(key);
        const metro = place.metro;
        map.outlineMetro(metro && places[metro] ? places[metro].counties : null);
      } else {
        map.highlight(null);
        map.outlineMetro(null);
      }
    }

    // A pick below the map scrolls the map back into view.
    function selectFromList(key) {
      select(key);
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      $("map-title").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }

    function renderWindow() {
      $("lede").textContent = rules.nationalLede({ ...data.windowFor(windows, "us", end), end, cuts: meta.classes.gap });
      landing.render($("lists"), { windows, places, meta, end, onSelect: selectFromList });
      $("cite-text").textContent = cite.line({ key: "us", name: places.us.name, end, view: "gap" });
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
