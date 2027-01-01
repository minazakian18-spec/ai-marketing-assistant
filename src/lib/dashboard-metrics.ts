// Pure helpers for reporting periods, honest percentage changes and rates,
// and buckets for charts. Used by the dashboard, /api/dashboard and the
// period picker (components/period-picker.tsx). No fetching here.

export const PERIODS = [
  { id: "today", label: "Vandaag" },
  { id: "7d", label: "Laatste 7 dagen" },
  { id: "30d", label: "Laatste 30 dagen" },
  { id: "month", label: "Deze maand" },
  { id: "90d", label: "Laatste 90 dagen" },
  { id: "all", label: "Alle tijd" },
] as const;
export type PeriodId = (typeof PERIODS)[number]["id"];
/** A ready-made choice, or days the user picked: "2026-12-03..2026-12-18". */
export type Period = PeriodId | `${string}..${string}`;
export const DEFAULT_PERIOD: Period = "30d";
export const PERIOD_KEY = "mafix.dashboard.period.v1";
export const isPeriod = (v: unknown): v is PeriodId => PERIODS.some((p) => p.id === v);

const DAY = 86_400_000;
const two = (n: number) => String(n).padStart(2, "0");

// ---------- Days ("yyyy-mm-dd", never shifted by a time zone) ----------
/** yyyy-mm-dd in local time. */
export const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
/** A day that exists: no 31 February. */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + "T00:00:00Z");
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v && v >= "2000-01-01";
}
export const shiftDay = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
/** Number of days from a up to and including b. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
const localStart = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
/** A typed date: 3-12-2026, 03/12/26, 3 dec 2026 or 2026-12-03. "" when it is not a date. */
export function typedDay(text: string) {
  const t = text.trim().toLowerCase();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const nl = /^(\d{1,2})[\s./-]+(\d{1,2}|[a-z]{3,9})\.?[\s./-]+(\d{4}|\d{2})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  const [y, m, d] = iso ? iso.slice(1) : nl ? [nl[3], nl[2], nl[1]] : [];
  if (!y) return "";
  const month = /^\d/.test(m) ? Number(m) : MONTHS.findIndex((x) => m.startsWith(x) || (x === "mrt" && m.startsWith("maa"))) + 1;
  const day = `${y.length === 2 ? "20" + y : y}-${two(month)}-${two(Number(d))}`;
  return isDay(day) ? day : "";
}
/** 3-12-2026, the way a date is typed. */
export const writtenDay = (day: string) => day.split("-").map(Number).reverse().join("-");

/** Why these days cannot be chosen, or "" when they can. */
export function periodProblem(from: unknown, to: unknown, today: string) {
  if (!isDay(from) || !isDay(to)) return "Vul een geldige datum in, bijvoorbeeld 3-12-2026.";
  if (to > today || from > today) return "Kies een datum die niet in de toekomst ligt.";
  if (to < from) return "De einddatum ligt vóór de begindatum.";
  return "";
}

/** A saved or typed period that can be used today, otherwise null. */
export function readPeriod(v: unknown, now: number = Date.now()): Period | null {
  if (isPeriod(v)) return v;
  if (typeof v !== "string") return null;
  const [from, to, rest] = v.split("..");
  return rest === undefined && !periodProblem(from, to, isoDay(now)) ? `${from}..${to}` : null;
}

/** "3 – 18 dec 2026": only what differs is repeated. */
export function daysLabel(from: string, to: string) {
  const text = (day: string, parts: Intl.DateTimeFormatOptions) => new Date(day + "T00:00:00Z").toLocaleDateString("nl-NL", { timeZone: "UTC", ...parts }).replace(/\./g, "");
  const full = (day: string) => text(day, { day: "numeric", month: "short", year: "numeric" });
  if (from === to) return full(to);
  if (from.slice(0, 7) === to.slice(0, 7)) return Number(from.slice(8)) + " – " + full(to);
  if (from.slice(0, 4) === to.slice(0, 4)) return text(from, { day: "numeric", month: "short" }) + " – " + full(to);
  return full(from) + " – " + full(to);
}
export function periodLabel(p: Period) {
  const known = PERIODS.find((x) => x.id === p);
  if (known) return known.label;
  const [from, to] = p.split("..");
  return daysLabel(from, to);
}

// ---------- Moments ----------
export type Range = {
  /** Null = from the very beginning ("Alle tijd"). */
  from: string | null;
  to: string;
  start: number;
  end: number;
  /** The stretch to compare with; null when there is nothing before it. */
  previousStart: number | null;
  previousEnd: number | null;
  days: number | null;
  compare: "before" | "month" | null;
};

/**
 * From day to day as moments, with the same days right before it to compare
 * with. Days still running are compared up to the same time of day, so half a
 * Monday is never set against a whole Sunday.
 * `month`: compare with the same days of last month instead.
 * `startOf`: when a day starts; the server passes Dutch time.
 */
export function rangeOf(from: string | null, to: string, now: number, { month = false, startOf = localStart }: { month?: boolean; startOf?: (day: string) => number } = {}): Range {
  const end = Math.min(now, startOf(shiftDay(to, 1)) - 1);
  if (!from) return { from: null, to, start: 0, end, previousStart: null, previousEnd: null, days: null, compare: null };
  const start = startOf(from);
  const days = daysBetween(from, to);
  const before = month ? shiftDay(from, -1).slice(0, 8) + "01" : shiftDay(from, -days);
  const previousStart = startOf(before);
  // The time of day on the last day, so a change of the clock does not matter.
  const lastDay = end - startOf(to);
  const previousEnd = Math.min(startOf(shiftDay(before, days - 1)) + lastDay, start - 1);
  return { from, to, start, end, previousStart, previousEnd, days, compare: month ? "month" : "before" };
}

/** The chosen period in this browser. */
export function periodRange(p: Period, now: number | Date = Date.now()): Range {
  const at = Number(now);
  const today = isoDay(at);
  if (p === "all") return rangeOf(null, today, at);
  if (p === "today") return rangeOf(today, today, at);
  if (p === "month") return rangeOf(today.slice(0, 8) + "01", today, at, { month: true });
  if (p === "7d" || p === "30d" || p === "90d") return rangeOf(shiftDay(today, 1 - Number(p.slice(0, -1))), today, at);
  const [from, to] = p.split("..");
  return rangeOf(from, to, at);
}

/** What /api/dashboard is asked for this period. */
export function periodQuery(p: Period, now: number = Date.now()) {
  const r = periodRange(p, now);
  return "from=" + (r.from ?? "all") + "&to=" + r.to + (p === "month" ? "&compare=month" : "");
}

export const inRange = (t: number, r: Range) => t >= r.start && t <= r.end;
export const inPrevious = (t: number, r: Range) => r.previousStart !== null && r.previousEnd !== null && t >= r.previousStart && t <= r.previousEnd;

/** Counts in the period and the period before (null: nothing to compare with). */
export function countIn(times: number[], range: Range) {
  return {
    value: times.filter((t) => inRange(t, range)).length,
    previous: range.previousStart === null ? null : times.filter((t) => inPrevious(t, range)).length,
  };
}

// ---------- Chart buckets ----------
export type Unit = "day" | "week" | "month";
/** Per day up to a month, per week up to half a year, then per month. */
export const unitFor = (days: number): Unit => (days <= 31 ? "day" : days <= 183 ? "week" : "month");
const bucketStart = (day: string, unit: Unit) =>
  unit === "month" ? day.slice(0, 8) + "01" : unit === "week" ? shiftDay(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7)) : day;

/** Empty buckets for a stretch of days, oldest first, with a place for each day. */
export function buckets(from: string, to: string) {
  const unit = unitFor(daysBetween(from, to));
  const keys: string[] = [];
  for (let k = bucketStart(from, unit); k <= to; k = unit === "month" ? shiftDay(k, 32).slice(0, 8) + "01" : shiftDay(k, unit === "week" ? 7 : 1)) keys.push(k);
  const index = new Map(keys.map((k, i) => [k, i]));
  // First and last bucket hold only the days inside the period.
  const labels = keys.map((k, i) => {
    const first = i ? k : from;
    const last = i < keys.length - 1 ? shiftDay(keys[i + 1], -1) : to;
    return unit === "month" ? new Date(k + "T00:00:00Z").toLocaleDateString("nl-NL", { timeZone: "UTC", month: "short", year: "numeric" }).replace(".", "") : daysLabel(first, last).replace(/ \d{4}/g, "");
  });
  return { unit, keys, labels, at: (day: string) => index.get(bucketStart(day, unit)) ?? -1 };
}
export const UNIT_LABEL: Record<Unit, string> = { day: "per dag", week: "per week", month: "per maand" };

/** Counts over the period for a chart. "Alle tijd" starts at the first one. */
export function countBuckets(times: number[], range: Range) {
  const ok = times.filter((t) => Number.isFinite(t) && inRange(t, range));
  const from = range.from ?? (ok.length ? isoDay(Math.min(...ok)) : range.to);
  const b = buckets(from, range.to);
  const values = b.keys.map(() => 0);
  for (const t of ok) values[b.at(isoDay(t))]++;
  return { ...b, values };
}

/**
 * Change against the previous period, or null when there is nothing honest
 * to compare (no previous value, or the previous value is zero).
 * `good` says whether the change is desirable for this metric.
 */
export function delta(value: number | null | undefined, previous: number | null | undefined, higherIsBetter = true) {
  if (value == null || previous == null || !Number.isFinite(value) || !Number.isFinite(previous) || previous === 0) return null;
  const pct = ((value - previous) / previous) * 100;
  const rounded = Math.abs(pct) < 10 ? Math.round(pct * 10) / 10 : Math.round(pct);
  const direction = rounded > 0 ? "up" : rounded < 0 ? "down" : "same";
  const good = direction === "same" ? null : (direction === "up") === higherIsBetter;
  return { pct: rounded, direction, good } as const;
}

/** A share in percent, or null when the base is zero or unknown. */
export function rate(part: number | null | undefined, whole: number | null | undefined) {
  if (part == null || whole == null || !whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

const nl = new Intl.NumberFormat("nl-NL");
const nl1 = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });
export const fmt = (n: number) => nl.format(Math.round(n));
export const fmt1 = (n: number) => nl1.format(n);
/** Short form for large numbers: 12,4K, 1,2M. */
export function compact(n: number) {
  if (Math.abs(n) >= 1e6) return nl1.format(n / 1e6) + " mln";
  if (Math.abs(n) >= 10_000) return nl1.format(n / 1e3) + "K";
  return nl.format(Math.round(n));
}
export const euro = (n: number, digits = 0) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
export const pct = (n: number) => nl1.format(n) + "%";
