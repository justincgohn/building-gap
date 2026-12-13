// Page start. Task 6 shell: loads the data, fills the footer date, the map
// key, the map source line and the citation for the national view.
// Tasks 7 to 10 add the map, the lede, search, the detail and URL state.

import * as data from "./data.js";
import * as cite from "./cite.js";
import * as format from "./format.js";
import { CLASS_LABELS } from "./measure.js";

const $ = (id) => document.getElementById(id);

function legend(el) {
  const items = CLASS_LABELS.map((label, i) => [`gap-${i}`, label]).concat([["na", "Not available"]]);
  el.replaceChildren(...items.map(([cls, label]) => {
    const li = document.createElement("li");
    const sw = document.createElement("span");
    sw.className = `swatch ${cls}`;
    sw.setAttribute("aria-hidden", "true");
    li.append(sw, label);
    return li;
  }));
}

async function start() {
  const status = $("load-status");
  try {
    const { meta, places } = await data.load();
    const end = meta.end_years[meta.end_years.length - 1];
    const through = meta.data_through || {};
    $("data-date").textContent =
      `Data generated ${format.longDate(meta.generated)}. Permits and population through ${through.bps}.`;
    legend($("legend"));
    cite.fillSourceLine($("map-source"), meta, ["bps", "popest", "acs", "decennial"]);
    $("cite-text").textContent = cite.line({ key: "us", name: places.us.name, end, view: "gap" });
    cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
    status.textContent = "";
  } catch (err) {
    status.textContent = `The data did not load. Reload the page to try again. (${err.message})`;
  }
}

start();
