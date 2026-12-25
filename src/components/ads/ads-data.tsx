"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useCallback, useEffect, useRef, useState } from "react";

// Shared Google Ads data for the tabs of /ads: connection status, the report
// for a period (GET /api/integrations/google_ads/report, measured by Google
// Ads) and the period picker. Read-only: Mafix never changes campaigns.

export type Totals = { cost: number; clicks: number; impressions: number; conversions: number; value: number };
export type AdsReport = {
  account: { id: string; name: string; currency: string };
  period: { from: string; to: string; days: number };
  unit: "date" | "week" | "month";
  current: Totals;
  previous: Totals;
  weeks: ({ week: string } & Totals)[];
  campaigns: ({ id: string; name: string; status: string; type: string; dailyBudget: number } & Totals)[];
  searchTerms: ({ term: string } & Totals)[];
};
export type AdsStatus = { connected: boolean; status: string; email: string | null; customerId: string | null };
export type Range = { from: string; to: string };

export const ADS_BASE = "/api/integrations/google_ads/";
export const CAMPAIGN_STATUS: Record<string, string> = { ENABLED: "Actief", PAUSED: "Gepauzeerd", REMOVED: "Verwijderd" };
export const CAMPAIGN_TYPE: Record<string, string> = { SEARCH: "Zoeken", PERFORMANCE_MAX: "Performance Max", DISPLAY: "Display", VIDEO: "Video", SHOPPING: "Shopping", LOCAL: "Lokaal", SMART: "Slim", DEMAND_GEN: "Demand Gen" };

export const shortDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
export const monthName = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { month: "long", year: "numeric" });
export const ratio = (a: number, b: number) => (b ? a / b : 0);

// Periods end yesterday (today is still incomplete in Google Ads), except
// "Deze maand" and "Dit jaar", which run until today.
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));
export const PRESETS: { id: string; label: string; range: () => Range }[] = [
  { id: "7", label: "Laatste 7 dagen", range: () => ({ from: daysAgo(7), to: daysAgo(1) }) },
  { id: "30", label: "Laatste 30 dagen", range: () => ({ from: daysAgo(30), to: daysAgo(1) }) },
  { id: "90", label: "Laatste 90 dagen", range: () => ({ from: daysAgo(90), to: daysAgo(1) }) },
  {
    id: "month",
    label: "Deze maand",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) };
    },
  },
  {
    id: "lastmonth",
    label: "Vorige maand",
    range: () => {
      const n = new Date();
      return { from: iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), to: iso(new Date(n.getFullYear(), n.getMonth(), 0)) };
    },
  },
  { id: "6m", label: "Laatste 6 maanden", range: () => ({ from: daysAgo(182), to: daysAgo(1) }) },
  { id: "year", label: "Dit jaar", range: () => ({ from: iso(new Date(new Date().getFullYear(), 0, 1)), to: iso(new Date()) }) },
  { id: "12m", label: "Laatste 12 maanden", range: () => ({ from: daysAgo(365), to: daysAgo(1) }) },
  { id: "custom", label: "Aangepast…", range: () => ({ from: daysAgo(30), to: daysAgo(1) }) },
];

export type Period = { preset: string; range: Range };
export const period = (preset: string): Period => ({ preset, range: PRESETS.find((p) => p.id === preset)!.range() });

const reportUrl = (from: string, to: string) => ADS_BASE + "report?" + new URLSearchParams({ from, to });
/** Connection status; null while loading. Test mode is never connected. */
export function useAdsStatus(demo: boolean | null) {
  const [status, setStatus] = useState<AdsStatus | null>(() => lastAnswer<AdsStatus>(ADS_BASE + "status") ?? null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (demo === null) return;
    if (demo) return setStatus({ connected: false, status: "disconnected", email: null, customerId: null });
    setError("");
    const r = await apiFetch(ADS_BASE + "status").catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setError(d.error || "De status van Google Ads kon niet worden geladen.");
    setStatus(d);
  }, [demo]);
  useEffect(() => {
    void load();
  }, [load]);
  return { status, error, reload: load };
}

export type AdsState = "loading" | "demo" | "disconnected" | "choose" | "reconnect" | "connected";
export function adsState(demo: boolean | null, s: AdsStatus | null): AdsState {
  if (demo) return "demo";
  if (!s) return "loading";
  if (!s.connected) return "disconnected";
  if (s.status === "reconnect_required") return "reconnect";
  if (s.status !== "connected" || !s.customerId) return "choose";
  return "connected";
}

/**
 * Reports per period, kept while the page is open so switching tabs or
 * returning to a period does not ask Google again.
 */
export function useAdsReport(range: Range, enabled: boolean) {
  const cache = useRef(new Map<string, AdsReport>());
  const key = range.from + "_" + range.to;
  const [shown, setShown] = useState<{ key: string; report: AdsReport } | null>(() => {
    const report = lastAnswer<AdsReport>(reportUrl(range.from, range.to));
    return report ? { key, report } : null;
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(
    async (force = false) => {
      if (!enabled) return;
      const [from, to] = key.split("_");
      const hit = cache.current.get(key);
      if (hit && !force) {
        setShown({ key, report: hit });
        setError("");
        return;
      }
      const known = lastAnswer<AdsReport>(reportUrl(from, to));
      if (known) setShown({ key, report: known });
      setLoading(true);
      setError("");
      const r = await apiFetch(reportUrl(from, to)).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      setLoading(false);
      if (!r?.ok) return setError(d.error || "De cijfers uit Google Ads konden niet worden geladen.");
      cache.current.set(key, d);
      setShown({ key, report: d });
    },
    [key, enabled],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return { report: shown?.key === key ? shown.report : null, error, loading, reload: () => load(true) };
}

/** Google is still reviewing Mafix' API access (developer token not approved). */
export const awaitingApproval = (message: string) => /wacht nog op toegang/i.test(message);

export function PeriodPicker({ value, onChange, disabled, id = "ads-period" }: { value: Period; onChange: (p: Period) => void; disabled?: boolean; id?: string }) {
  const [custom, setCustom] = useState<Range>(value.range);
  const today = daysAgo(0);
  return (
    <div className="ads-range" role="group" aria-label="Periode">
      <label className="sr-only" htmlFor={id}>
        Periode
      </label>
      <select
        id={id}
        value={value.preset}
        disabled={disabled}
        onChange={(e) => {
          const p = e.target.value;
          if (p === "custom") onChange({ preset: p, range: value.range });
          else onChange(period(p));
        }}
      >
        {PRESETS.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label}
          </option>
        ))}
      </select>
      {value.preset === "custom" && (
        <form
          className="ads-range-custom"
          onSubmit={(e) => {
            e.preventDefault();
            if (custom.from && custom.to && custom.from <= custom.to) onChange({ preset: "custom", range: { ...custom } });
          }}
        >
          <label>
            Van <input type="date" value={custom.from} max={custom.to || today} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} required />
          </label>
          <label>
            t/m <input type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} required />
          </label>
          <button type="submit" className="button secondary" disabled={disabled || !custom.from || !custom.to || custom.from > custom.to}>
            Toepassen
          </button>
        </form>
      )}
    </div>
  );
}
