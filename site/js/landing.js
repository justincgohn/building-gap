// The arrival view below the lede: the place search box, and the ranked
// lists of large metros with the full metro table.
//
// Pure helpers (metroRows, ranked, sortRows, signed, barParts) are tested in
// tests/landing.test.mjs. render() and mountSearch() need a DOM.
//
// Nothing here keeps the selection or writes URLs. A pick in the search or a
// click on a list row calls onSelect(key); the page decides the rest.

import * as format from "./format.js";
import * as cite from "./cite.js";
import { gapPer1k, isSmall } from "./measure.js";
import { windowFor } from "./data.js";
import { buildIndex, find } from "./search.js";

// Large metro: population of 500,000 or more in the window's end year.
export const LARGE_METRO = 500_000;
// Metros in each ranked list.
export const LIST_SIZE = 10;
// The most search results shown at once.
export const SEARCH_LIMIT = 40;

const LIST_SOURCES = ["bps", "popest", "acs", "decennial", "cbsa"];

const missing = (x) => x === null || x === undefined || Number.isNaN(x);

// One row per metro for the window ending in `end`:
// {key, name, pop, p, n, gap1k, small}. A metro whose unavailable_before is
// later than `end` has every figure null.
export function metroRows(windows, places, end) {
  const rows = [];
  for (const [key, place] of Object.entries(places)) {
    if (!place || place.kind !== "metro") continue;
    const off = place.unavailable_before != null && place.unavailable_before > end;
    const { p, n, pop } = off ? { p: null, n: null, pop: null } : windowFor(windows, key, end);
    rows.push({ key, name: place.name, pop, p, n, gap1k: gapPer1k(p, n, pop), small: isSmall(n, pop) === true });
  }
  return rows;
}

// The furthest behind and furthest ahead large metros. A metro with no gap
// or with the small-number flag is left out. Behind holds only negative gaps,
// ahead only positive ones.
export function ranked(rows, size = LIST_SIZE) {
  const eligible = rows.filter((r) => !missing(r.gap1k) && !r.small && r.pop >= LARGE_METRO);
  const behind = eligible.filter((r) => r.gap1k < 0).sort((a, b) => a.gap1k - b.gap1k).slice(0, size);
  const ahead = eligible.filter((r) => r.gap1k > 0).sort((a, b) => b.gap1k - a.gap1k).slice(0, size);
  return { behind, ahead };
}

// Rows sorted by a column, "ascending" or "descending". Missing values are
// always last; ties fall back to the name.
export function sortRows(rows, key, dir) {
  const sign = dir === "descending" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    const mx = missing(x);
    const my = missing(y);
    if (mx || my) return mx && my ? a.name.localeCompare(b.name) : mx ? 1 : -1;
    const c = key === "name" ? x.localeCompare(y) : x - y;
    return c !== 0 ? sign * c : a.name.localeCompare(b.name);
  });
}

// Gap per 1,000 with its sign: "+12.3", "-4.1", "0.0".
export function signed(x) {
  if (missing(x)) return "Not available";
  const shown = format.per1k(x);
  return x > 0 && shown !== "0.0" ? `+${shown}` : shown;
}

// A diverging bar on a track with zero in the middle. Percent of the track.
// `max` is the largest size shown, shared by both lists.
export function barParts(value, max) {
  const share = max > 0 ? Math.min(1, Math.abs(value) / max) : 0;
  const width = share * 50;
  return value < 0 ? { side: "behind", start: 50 - width, width } : { side: "ahead", start: 50, width };
}

// ---------- DOM ----------

// Shared with detail.js.
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

// A small diverging bar for a table row. Shared with detail.js.
export function bar(value, max) {
  const { side, start, width } = barParts(value, max);
  const fill = h("span", { class: `rank-bar-fill ${side}` });
  fill.style.left = `${start}%`;
  fill.style.width = `${width}%`;
  return h("span", { class: "rank-bar", "aria-hidden": "true" }, fill, h("span", { class: "rank-bar-zero" }));
}

// Said under a list with fewer than LIST_SIZE metros.
export function shortNote(k, side) {
  const word = side === "behind" ? "behind" : "ahead";
  if (k === 0) return `No large metro was ${word} in this window.`;
  return `Only ${k} large ${k === 1 ? "metro was" : "metros were"} ${word} in this window.`;
}

function list(title, rows, max, onSelect, id, side) {
  const items = rows.map((r, i) =>
    h(
      "li",
      {},
      h(
        "button",
        { type: "button", class: "rank-row", "data-key": r.key },
        h("span", { class: "rank-num num", text: String(i + 1) }),
        h("span", { class: "rank-name", text: r.name }),
        bar(r.gap1k, max),
        h("span", { class: "rank-value num", text: signed(r.gap1k) }),
      ),
    ),
  );
  const ol = h("ol", { class: "rank-list", "aria-labelledby": id }, ...items);
  ol.addEventListener("click", (event) => {
    const button = event.target.closest(".rank-row");
    if (button && onSelect) onSelect(button.dataset.key);
  });
  const col = h("div", { class: "rank-col" }, h("h3", { class: "rank-title", id, text: title }));
  if (rows.length) col.append(ol);
  if (rows.length < LIST_SIZE) col.append(h("p", { class: "state-note", text: shortNote(rows.length, side) }));
  return col;
}

const COLUMNS = [
  { key: "name", label: "Metro", num: false },
  { key: "pop", label: "Population", num: true },
  { key: "p", label: "Homes permitted", num: true },
  { key: "n", label: "Homes needed", num: true },
  { key: "gap1k", label: "Gap per 1,000", num: true },
];

const tableState = new WeakMap();

function cell(row, key) {
  const v = row[key];
  if (key === "gap1k") return signed(v);
  return missing(v) ? "Not available" : format.count(v);
}

function fullTable(host, rows, onSelect) {
  const state = tableState.get(host) || { key: "gap1k", dir: "ascending" };
  tableState.set(host, state);
  const sorted = sortRows(rows, state.key, state.dir);

  const head = h(
    "tr",
    {},
    ...COLUMNS.map((c) => {
      const th = h("th", { scope: "col", class: c.num ? "num" : "" });
      if (state.key === c.key) th.setAttribute("aria-sort", state.dir);
      const button = h(
        "button",
        { type: "button", class: "sort-button", "data-sort": c.key },
        c.label,
        h("span", { class: "sort-mark", "aria-hidden": "true", text: state.key === c.key ? (state.dir === "ascending" ? "▲" : "▼") : "" }),
      );
      th.append(button);
      return th;
    }),
  );

  const body = sorted.map((r) =>
    h(
      "tr",
      {},
      h(
        "th",
        { scope: "row" },
        h("button", { type: "button", class: "table-place", "data-key": r.key, text: r.name }),
        ...(r.small ? [" ", h("span", { class: "thin", text: "Small numbers" })] : []),
      ),
      ...COLUMNS.slice(1).map((c) => h("td", { class: "num", text: cell(r, c.key) })),
    ),
  );

  const table = h(
    "table",
    { class: "data-table metro-table" },
    h("caption", { class: "visually-hidden", text: "All metros. Select a column heading to sort." }),
    h("thead", {}, head),
    h("tbody", {}, ...body),
  );
  table.addEventListener("click", (event) => {
    const sort = event.target.closest(".sort-button");
    if (sort) {
      const key = sort.dataset.sort;
      if (state.key === key) state.dir = state.dir === "ascending" ? "descending" : "ascending";
      else {
        state.key = key;
        state.dir = key === "name" || key === "gap1k" ? "ascending" : "descending";
      }
      const fresh = fullTable(host, rows, onSelect);
      host.replaceChildren(fresh);
      fresh.querySelector(`[data-sort="${key}"]`).focus();
      return;
    }
    const place = event.target.closest(".table-place");
    if (place && onSelect) onSelect(place.dataset.key);
  });
  return table;
}

// Draw the ranked lists and the full metro table in `el` for the window
// ending in `end`. Called again when the window changes; the table keeps its
// sort and the details box keeps its open state.
export function render(el, { windows, places, meta, end, onSelect }) {
  const rows = metroRows(windows, places, end);
  const { behind, ahead } = ranked(rows);
  const max = Math.max(1, ...[...behind, ...ahead].map((r) => Math.abs(r.gap1k)));
  const titleId = "lists-title";

  let details = el.querySelector("details.all-metros");
  const open = details ? details.open : false;
  let tableHost = el.querySelector(".metro-table-host");
  if (!tableHost) tableHost = h("div", { class: "table-scroll metro-table-host" });

  el.replaceChildren(
    h("h2", { class: "exhibit-title", id: titleId, text: `Large metros furthest behind and furthest ahead, ${format.windowLabel(end)}` }),
    h("p", {
      class: "dek",
      text: `Metros of ${format.count(LARGE_METRO)} people or more. Gap: homes permitted minus homes needed, per 1,000 residents.`,
    }),
    h(
      "div",
      { class: "rank-grid exhibit-body" },
      list("Furthest behind", behind, max, onSelect, "rank-behind", "behind"),
      list("Furthest ahead", ahead, max, onSelect, "rank-ahead", "ahead"),
    ),
    h("p", { class: "source-line", text: cite.sourceLine(meta, LIST_SOURCES) }),
  );

  details = h("details", { class: "all-metros" });
  details.open = open;
  const summary = h("summary", { class: "button all-metros-summary", text: `See all ${format.count(rows.length)} metros` });
  tableHost.replaceChildren(fullTable(tableHost, rows, onSelect));
  details.append(
    summary,
    h("p", { class: "dek", text: `Every metro, ${format.windowLabel(end)}. Small numbers marks a metro with fewer than 10,000 residents, or whose homes needed is under 100 either way.` }),
    tableHost,
    h("p", { class: "source-line", text: cite.sourceLine(meta, LIST_SOURCES) }),
  );
  el.append(details);
}

// Latest population for every place, for ordering search results.
export function latestPopulation(windows) {
  const out = {};
  for (const [key, row] of Object.entries(windows.places || {})) {
    const pop = (row.pop || []).filter((v) => !missing(v));
    if (pop.length) out[key] = pop[pop.length - 1];
  }
  return out;
}

const KIND_WORDS = { metro: "Metro", county: "County", nation: "Nation" };

let comboCount = 0;

// Turn a text input into a combobox over every place. Arrow keys move through
// the list, Enter picks, Escape closes the list or clears the box.
export function mountSearch(input, { places, windows, onSelect }) {
  const index = buildIndex(places, latestPopulation(windows));
  const id = `place-results-${++comboCount}`;
  const listbox = h("ul", { class: "search-results", id, role: "listbox", "aria-label": "Matching places" });
  const note = h("p", { class: "search-note" });
  const popup = h("div", { class: "search-popup" }, listbox, note);
  popup.hidden = true;
  const status = h("p", { class: "visually-hidden", role: "status", "aria-live": "polite" });
  input.insertAdjacentElement("afterend", popup);
  popup.insertAdjacentElement("afterend", status);
  input.parentElement.classList.add("search-wrap");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", id);
  input.setAttribute("aria-expanded", "false");

  let results = [];
  let active = -1;

  function close() {
    popup.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function setActive(i) {
    active = i;
    const items = listbox.querySelectorAll("[role=option]");
    items.forEach((li, j) => li.setAttribute("aria-selected", String(j === i)));
    if (i >= 0 && items[i]) {
      input.setAttribute("aria-activedescendant", items[i].id);
      items[i].scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function update() {
    const found = find(index, input.value, SEARCH_LIMIT + 1);
    const more = found.length > SEARCH_LIMIT;
    results = found.slice(0, SEARCH_LIMIT);
    active = -1;
    if (!input.value.trim()) {
      listbox.replaceChildren();
      status.textContent = "";
      close();
      return;
    }
    const items = results.map((r, i) =>
      h(
        "li",
        { id: `${id}-${i}`, role: "option", "aria-selected": "false", class: "search-option", "data-index": String(i) },
        h("span", { class: "search-option-label", text: r.label }),
        h("span", { class: "search-option-kind", text: KIND_WORDS[r.kind] || "" }),
      ),
    );
    listbox.replaceChildren(...items);
    listbox.hidden = !results.length;
    note.textContent = !results.length
      ? "No county or metro matches."
      : more
        ? `Showing the first ${SEARCH_LIMIT}. Type more to narrow the list.`
        : "";
    note.hidden = !note.textContent;
    popup.hidden = false;
    input.setAttribute("aria-expanded", "true");
    input.removeAttribute("aria-activedescendant");
    const n = results.length;
    status.textContent = n === 0 ? "No matches." : `${n}${more ? " or more" : ""} ${n === 1 ? "match" : "matches"}. Use the arrow keys to choose.`;
  }

  function pick(i) {
    const r = results[i];
    if (!r) return;
    input.value = r.label;
    close();
    status.textContent = `${r.label} selected.`;
    if (onSelect) onSelect(r.key);
  }

  input.addEventListener("input", update);
  input.addEventListener("keydown", (event) => {
    const openNow = !popup.hidden;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!openNow) update();
      if (results.length) setActive(active < results.length - 1 ? active + 1 : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!openNow) update();
      if (results.length) setActive(active > 0 ? active - 1 : results.length - 1);
    } else if (event.key === "Enter") {
      if (openNow && results.length) {
        event.preventDefault();
        pick(active >= 0 ? active : 0);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (openNow) close();
      else {
        input.value = "";
        listbox.replaceChildren();
        status.textContent = "";
      }
    } else if (event.key === "Home" || event.key === "End") {
      if (openNow && active >= 0 && results.length) {
        event.preventDefault();
        setActive(event.key === "Home" ? 0 : results.length - 1);
      }
    }
  });
  // mousedown keeps focus in the box, so the list does not close before the click.
  listbox.addEventListener("mousedown", (event) => event.preventDefault());
  listbox.addEventListener("click", (event) => {
    const li = event.target.closest(".search-option");
    if (li) pick(Number(li.dataset.index));
  });
  input.addEventListener("blur", () => close());
  input.addEventListener("focus", () => {
    if (input.value.trim() && popup.hidden) update();
  });

  return { close };
}
