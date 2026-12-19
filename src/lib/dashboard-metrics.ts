// Pure helpers for the dashboard widgets: reporting periods, honest
// percentage changes and rates, and day buckets for charts. No fetching here.

export const PERIODS = [
  { id: "today", label: "Vandaag", short: "vandaag" },
  { id: "7d", label: "Laatste 7 dagen", short: "7 dagen" },
  { id: "30d", label: "Laatste 30 dagen", short: "30 dagen" },
  { id: "month", label: "Deze maand", short: "deze maand" },
  { id: "90d", label: "Laatste 90 dagen", short: "90 dagen" },
] as const;
export type PeriodId = (typeof PERIODS)[number]["id"];
export const DEFAULT_PERIOD: PeriodId = "30d";
export const PERIOD_KEY = "mafix.dashboard.period.v1";
export const isPeriod = (v: unknown): v is PeriodId => PERIODS.some((p) => p.id === v);
export const periodLabel = (id: PeriodId) => PERIODS.find((p) => p.id === id)!.label;

const DAY = 86_400_000;
const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** The chosen period and the equally long stretch right before it. */
export function periodRange(id: PeriodId, now = Date.now()) {
  let start: number;
  if (id === "today") start = startOfDay(now);
  else if (id === "month") {
    const d = new Date(now);
    start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  } else start = startOfDay(now) - ({ "7d": 6, "30d": 29, "90d": 89 } as const)[id] * DAY;
  const length = now - start;
  // "Deze maand" compares with the same stretch of last month (never a full month).
  const previousStart = id === "month" ? new Date(new Date(start).getFullYear(), new Date(start).getMonth() - 1, 1).getTime() : start - length;
  const previousEnd = id === "month" ? Math.min(previousStart + length, start) : start;
  const days = Math.max(1, Math.ceil(length / DAY));
  return { start, end: now, previousStart, previousEnd, days };
}

/** yyyy-mm-dd in local time, for providers that take dates (Google Ads). */
export const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Counts in the period and the period before. */
export function countIn(times: number[], range: ReturnType<typeof periodRange>) {
  const ok = times.filter(Number.isFinite);
  return {
    value: ok.filter((t) => t >= range.start && t <= range.end).length,
    previous: ok.filter((t) => t >= range.previousStart && t < range.previousEnd).length,
  };
}

/** Counts per day across the period (oldest first); at least 7 points. */
export function dailyBuckets(times: number[], range: ReturnType<typeof periodRange>) {
  const days = Math.max(7, range.days);
  const first = startOfDay(range.end) - (days - 1) * DAY;
  const out = new Array(days).fill(0);
  for (const t of times) {
    if (!Number.isFinite(t) || t < first || t > range.end) continue;
    out[Math.min(days - 1, Math.floor((t - first) / DAY))]++;
  }
  return out;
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
