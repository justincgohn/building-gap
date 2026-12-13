// Place search: an index of every county, metro and the nation, and matching.
// Pure: no DOM. The combobox that uses it is in landing.js.
//
// Matching ignores case, accents and punctuation. A place matches when the
// query is found in its name, in one of its short names (places.short), or in
// "<name>, <state>". Results rank metros first, then counties, then the
// nation. Within a kind, a match at the start of a name beats a match inside
// it, then the larger population comes first, then the label A to Z.

const KIND_ORDER = { metro: 0, county: 1, nation: 2 };
const NATION_ALIASES = ["U.S.", "USA", "America"];

// Lower case, no accents, every run of punctuation or space as one space.
export function normalize(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// The label shown for a place: "Travis County, TX", the full CBSA name for a
// metro (it already ends in its states), "United States" for the nation.
export function labelFor(place) {
  if (!place) return "";
  if (place.kind === "county" && place.state) return `${place.name}, ${place.state}`;
  return place.name;
}

// population: optional {key: number}, used to order matches of equal quality.
export function buildIndex(places, population = {}) {
  const entries = [];
  for (const [key, place] of Object.entries(places || {})) {
    if (!place || !(place.kind in KIND_ORDER)) continue;
    const texts = [place.name, ...(place.short || [])];
    if (place.state) texts.push(`${place.name}, ${place.state}`);
    if (place.kind === "nation") texts.push(...NATION_ALIASES);
    const label = labelFor(place);
    entries.push({
      key,
      kind: place.kind,
      label,
      sortLabel: normalize(label),
      fields: [...new Set(texts.map(normalize).filter(Boolean))],
      pop: Number.isFinite(population[key]) ? population[key] : 0,
    });
  }
  return { entries };
}

// 0 for a match at the start of a field, 1 for a match inside one, null for none.
function quality(entry, q) {
  let best = null;
  for (const f of entry.fields) {
    const at = f.indexOf(q);
    if (at === 0) return 0;
    if (at > 0) best = 1;
  }
  return best;
}

// Up to `limit` matches as [{key, label, kind}], best first.
export function find(index, query, limit = 10) {
  const q = normalize(query);
  if (!q || !index) return [];
  const hits = [];
  for (const e of index.entries) {
    const m = quality(e, q);
    if (m !== null) hits.push({ e, m });
  }
  hits.sort(
    (a, b) =>
      KIND_ORDER[a.e.kind] - KIND_ORDER[b.e.kind] ||
      a.m - b.m ||
      b.e.pop - a.e.pop ||
      a.e.sortLabel.localeCompare(b.e.sortLabel),
  );
  return hits.slice(0, limit).map(({ e }) => ({ key: e.key, label: e.label, kind: e.kind }));
}
