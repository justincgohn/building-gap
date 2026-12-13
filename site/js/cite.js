// Source lines under every exhibit, the "Cite this view" line, and the copy
// and print buttons.

import * as format from "./format.js";
import { write } from "./state.js";

export const SITE_TITLE = "The Building Gap";
export const SITE_URL = "https://justincgohn.github.io/building-gap/";
export const BYLINE = "Justin C Gohn CRE MAI";
export const BYLINE_URL = "https://justingohn.com";

// "Source: <publisher>, <series>; <series>. Data through <YYYY>."
// Keys name entries in meta.sources. A publisher is named once for a run of
// its series. The year is the latest data_through among the keys that have one.
// When the keys include ACS household size and it ends before that year, the
// line says so: "Data through 2025 (household size through 2024)."
export function sourceLine(meta, keys) {
  const sources = (meta && meta.sources) || {};
  const through = (meta && meta.data_through) || {};
  const parts = [];
  let last = null;
  let year = null;
  for (const k of keys) {
    const s = sources[k];
    if (!s) continue;
    parts.push(s.publisher === last ? s.series : `${s.publisher}, ${s.series}`);
    last = s.publisher;
    const y = through[k];
    if (Number.isFinite(y) && (year === null || y > year)) year = y;
  }
  if (!parts.length) return "";
  if (year === null) return `Source: ${parts.join("; ")}.`;
  const acs = keys.includes("acs") && sources.acs ? through.acs : null;
  const size = Number.isFinite(acs) && acs < year ? ` (household size through ${acs})` : "";
  return `Source: ${parts.join("; ")}. Data through ${year}${size}.`;
}

// The query string for a view, in the canonical form from state.js. The end
// year is always kept so a citation names the same window after new data.
export function query(view) {
  return write(view);
}

// The citation for the current view, for copying.
// view: {key, name, end, view: "gap" | "rate"}.
export function line(view) {
  const scope = view.view === "rate" ? ", permits per 1,000 residents" : "";
  return `${SITE_TITLE}: ${view.name}, ${format.windowLabel(view.end)}${scope}. By ${BYLINE}. ${SITE_URL}${query(view)}`;
}

// Fill a .source-line element.
export function fillSourceLine(el, meta, keys) {
  el.textContent = sourceLine(meta, keys);
}

// Wire the copy and print buttons once.
export function mount({ textEl, copyButton, printButton, statusEl }) {
  copyButton.addEventListener("click", async () => {
    const text = textEl.textContent;
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = "Copied.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(textEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      statusEl.textContent = "Selected. Press Command C or Control C to copy.";
    }
    setTimeout(() => { statusEl.textContent = ""; }, 4000);
  });
  if (printButton) printButton.addEventListener("click", () => window.print());
}
