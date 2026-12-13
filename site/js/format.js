// Number and date formatting for every page.
// Inputs are finite numbers. Callers decide what to show for missing values.

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const LONG_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

// Drop the sign from a value that rounds to zero, so -0.04 never shows as "-0.0".
function unsigned(text) {
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
}

// Round to a multiple of `step`, half away from zero.
function roundTo(x, step) {
  const r = Math.sign(x) * Math.floor(Math.abs(x) / step + 0.5) * step;
  return r === 0 ? 0 : r;
}

// A count of homes for a sentence: nearest thousand at 10,000 and up,
// nearest hundred from 1,000, nearest ten from 100, exact below 100.
// homes(52340) is "52,000", homes(3) is "3". The step is chosen on the size
// before rounding, so 9,999 gives "10,000" and 99 stays "99".
export function homes(n) {
  const size = Math.abs(n);
  const step = size >= 10_000 ? 1000 : size >= 1000 ? 100 : size >= 100 ? 10 : 1;
  return unsigned(WHOLE.format(roundTo(n, step)));
}

// True when homes(n) prints an exact count (under 100), so a sentence should
// not say "about".
export function homesExact(n) {
  return Math.abs(n) < 100;
}

// homes(n) with the noun: "1 home", "3 homes", "52,000 homes".
export function homesWithNoun(n) {
  const text = homes(n);
  return `${text} ${text === "1" || text === "-1" ? "home" : "homes"}`;
}

// A whole number in full, with commas: count(7865881) is "7,865,881".
export function count(n) {
  return unsigned(WHOLE.format(Math.round(n)));
}

// A rate per 1,000 residents, one decimal: per1k(21.43) is "21.4".
export function per1k(x) {
  return unsigned(x.toFixed(1));
}

// Homes permitted per home needed, two decimals: ratio(1.25) is "1.25".
export function ratio(x) {
  return x.toFixed(2);
}

// A percentile, whole number: percentile(93.6) is "94%".
export function percentile(x) {
  return `${Math.round(x)}%`;
}

// An integer with its English ordinal suffix: ordinal(34) is "34th".
export function ordinal(n) {
  const lastTwo = Math.abs(n) % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[Math.abs(n) % 10] ?? "th";
  return `${n}${suffix}`;
}

// The window ending in `end`, in words: "the five years through 2024".
export function windowLabel(end) {
  return `the five years through ${end}`;
}

// The permit years of the window: "2020 to 2024". Never "Y-5 to Y".
export function windowSpan(end) {
  return `${end - 4} to ${end}`;
}

// An ISO date written out: longDate("2026-12-13") is "December 13, 2026".
export function longDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got ${iso}`);
  return LONG_DATE.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}
