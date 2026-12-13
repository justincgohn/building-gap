// Page start. Loads the data, draws the map, fills the footer date, the map
// source line and the citation for the national view.
// Tasks 8 to 10 add the lede, search, the detail and URL state.

import * as data from "./data.js";
import * as cite from "./cite.js";
import * as format from "./format.js";
import { createMap } from "./map.js";

const $ = (id) => document.getElementById(id);

async function start() {
  const status = $("load-status");
  try {
    const [{ meta, places, windows }, topo] = await Promise.all([data.load(), data.shapes()]);
    const end = meta.end_years[meta.end_years.length - 1];
    const through = meta.data_through || {};
    $("data-date").textContent =
      `Data generated ${format.longDate(meta.generated)}. Permits and population through ${through.bps}.`;
    // Until Task 10's state.js owns selection, a click only marks the county
    // and outlines its metro on the map.
    const map = createMap($("map"), {
      topo,
      windows,
      meta,
      places,
      viewButtons: { gap: $("view-gap"), rate: $("view-rate") },
      titleEl: $("map-title"),
      onSelect(key) {
        map.highlight(key);
        const metro = places[key] && places[key].metro;
        map.outlineMetro(metro && places[metro] ? places[metro].counties : null);
      },
    });
    cite.fillSourceLine($("map-source"), meta, ["bps", "popest", "acs", "decennial"]);
    $("cite-text").textContent = cite.line({ key: "us", name: places.us.name, end, view: "gap" });
    cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
    status.textContent = "";
  } catch (err) {
    status.textContent = `The data did not load. Reload the page to try again. (${err.message})`;
  }
}

start();
