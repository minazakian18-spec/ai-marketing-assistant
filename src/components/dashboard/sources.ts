"use client";
// Shared reads for dashboard widgets. Each URL is fetched at most once per
// five minutes and shared by every widget that needs it, so reordering,
// resizing or hiding widgets never triggers new requests. Nothing here calls
// an AI model or spends credits. Demo mode never fetches.
import { useEffect, useState } from "react";
import { isBrowserDemo } from "@/lib/demo";

export type Load<T> =
  | { state: "idle" }
  | { state: "demo" }
  | { state: "loading" }
  | { state: "ok"; data: T }
  | { state: "error"; status: number; message: string };

const TTL = 5 * 60_000;
const cache = new Map<string, { at: number; promise: Promise<Load<unknown>> }>();

function read<T>(url: string): Promise<Load<T>> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.promise as Promise<Load<T>>;
  const promise = fetch(url, { cache: "no-store" })
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok) return { state: "error", status: r.status, message: (body as { error?: string }).error || "Niet beschikbaar" } as Load<T>;
      return { state: "ok", data: body as T } as Load<T>;
    })
    .catch(() => ({ state: "error", status: 0, message: "Geen verbinding" }) as Load<T>);
  cache.set(url, { at: Date.now(), promise });
  // Failed reads are retried on the next mount instead of being cached.
  void promise.then((r) => { if (r.state === "error") cache.delete(url); });
  return promise;
}

/** Fetch `url` when `enabled`; null url or disabled means idle. */
export function useSource<T>(url: string | null, enabled = true): Load<T> {
  const [load, setLoad] = useState<Load<T>>({ state: "idle" });
  useEffect(() => {
    if (url && isBrowserDemo()) {
      setLoad({ state: "demo" });
      return;
    }
    if (!url || !enabled) {
      setLoad({ state: "idle" });
      return;
    }
    let live = true;
    setLoad({ state: "loading" });
    void read<T>(url).then((r) => live && setLoad(r));
    return () => {
      live = false;
    };
  }, [url, enabled]);
  return load;
}

// Response shapes of the existing endpoints (only the fields the dashboard reads).
export type GaReport = {
  users: { value: number; previous: number };
  sessions: { value: number; previous: number };
  newUsers: { value: number; previous: number };
  keyEvents: { value: number; previous: number };
  weeks: { week: string; users: number; sessions: number }[];
  channels: { name: string; sessions: number }[];
  pages: { path: string; views: number }[];
};
type Totals = { cost: number; clicks: number; impressions: number; conversions: number; value: number };
export type AdsReport = {
  account: { currency: string };
  period: { from: string; to: string; days: number };
  unit: "date" | "week" | "month";
  current: Totals;
  previous: Totals;
  weeks: ({ week: string } & Totals)[];
  campaigns: ({ id: string; name: string; status: string } & Totals)[];
};
export type EmailStats = { items: { campaignId: string; sentAt: string; status: string; recipients: number; sent: number; opened: number; clicked: number }[] };
