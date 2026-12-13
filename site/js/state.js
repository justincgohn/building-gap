// URL state. The page address names the place, the window end year and the
// map view: ?place=<key>&end=<Y>&view=<gap|rate>. A county key is its 5-digit
// FIPS code, a metro key is "m" plus its 5-digit CBSA code. A parameter at its
// default is left out: no place is the nation, the default end is the latest
// window with real ACS household size (defaultEnd), and the default view is
// gap. The bare page has no query string.
//
// Old links still open: #fips=NNNNN opens that county and ?metro=CBSA opens
// that metro. A place we do not have, or a year outside meta.end_years, falls
// back to the default.
//
// Pure functions. `location` is anything with `search` and `hash` strings.

const COUNTY = /^\d{5}$/;
const METRO = /^m\d{5}$/;

// The default window end: the latest end year whose household size is a real
// ACS figure, meta.data_through.acs. Later end years (household size carried
// forward) stay on the slider but are not the default. Without that field it
// is the latest end year.
export function defaultEnd(meta) {
  const ends = meta.end_years;
  const latest = ends[ends.length - 1];
  const acs = meta.data_through && meta.data_through.acs;
  if (!Number.isFinite(acs) || acs >= latest) return latest;
  const ok = ends.filter((y) => y <= acs);
  return ok.length ? ok[ok.length - 1] : latest;
}

// A key we can open: a county or metro in places.json.
function known(key, places) {
  const p = places[key];
  return Boolean(p) && (p.kind === "county" || p.kind === "metro");
}

// The place the link asks for, as a candidate key, before checking it.
// Returns undefined when the link names no place at all.
function askedPlace(params, hash) {
  const place = params.get("place");
  if (place) return place === "us" ? null : COUNTY.test(place) || METRO.test(place) ? place : "";
  const metro = params.get("metro");
  if (metro) return COUNTY.test(metro) ? `m${metro}` : "";
  const m = /^#fips=(.*)$/.exec(hash || "");
  if (m && m[1]) return COUNTY.test(m[1]) ? m[1] : "";
  return undefined;
}

// read(location, meta, places) -> {key|null, end, view, badPlace}
// badPlace is true when the link named a place we could not open.
export function read(location, meta, places) {
  const params = new URLSearchParams(location.search || "");
  const fallback = defaultEnd(meta);

  const asked = askedPlace(params, location.hash);
  let key = null;
  let badPlace = false;
  if (asked) {
    if (known(asked, places)) key = asked;
    else badPlace = true;
  } else if (asked === "") {
    badPlace = true;
  }

  const endText = params.get("end");
  const endNum = endText !== null && /^\d{4}$/.test(endText) ? Number(endText) : NaN;
  const end = meta.end_years.includes(endNum) ? endNum : fallback;

  const view = params.get("view") === "rate" ? "rate" : "gap";
  return { key, end, view, badPlace };
}

// write({key, end, view}, meta) -> "?place=...&end=...&view=..." or "".
// With meta, an end at the default window is left out. Without meta, the end is
// always kept, so a citation keeps naming the same window after new data.
export function write({ key, end, view }, meta) {
  const params = new URLSearchParams();
  if (key && key !== "us") params.set("place", key);
  if (end && !(meta && end === defaultEnd(meta))) params.set("end", String(end));
  if (view === "rate") params.set("view", "rate");
  const q = params.toString();
  return q ? `?${q}` : "";
}

// The canonical query for any link, old or new.
export function canonical(location, meta, places) {
  return write(read(location, meta, places), meta);
}
