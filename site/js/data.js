// Loads the site's data files from data/ with relative paths.
// meta, places and windows load at start. annual.json loads only when a place
// is opened, once. The map shapes load with the map.

const BASE = "data/";

async function getJson(name) {
  const res = await fetch(`${BASE}${name}`);
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  return res.json();
}

// {meta, places, windows}, fetched together.
export async function load() {
  const [meta, places, windows] = await Promise.all([
    getJson("meta.json"),
    getJson("places.json"),
    getJson("windows.json"),
  ]);
  return { meta, places, windows };
}

let annualPromise = null;

// Yearly permits by structure type and population. Fetched on first call;
// later calls share the same promise. A failed fetch is not cached.
export function annual() {
  if (!annualPromise) {
    annualPromise = getJson("annual.json").catch((err) => {
      annualPromise = null;
      throw err;
    });
  }
  return annualPromise;
}

let topoPromise = null;

// County shapes as TopoJSON (objects counties and states, lon/lat).
export function shapes() {
  if (!topoPromise) {
    topoPromise = getJson("counties.topo.json").catch((err) => {
      topoPromise = null;
      throw err;
    });
  }
  return topoPromise;
}

// One place's window figures for an end year: {p, n, pop}, each a number or null.
export function windowFor(windows, key, end) {
  const i = windows.end_years.indexOf(end);
  const row = windows.places[key];
  if (i < 0 || !row) return { p: null, n: null, pop: null };
  return { p: row.p[i] ?? null, n: row.n[i] ?? null, pop: row.pop[i] ?? null };
}
