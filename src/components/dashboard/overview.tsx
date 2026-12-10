"use client";
import { useEffect, useMemo, useState } from "react";
import type { Post } from "@/lib/types";
import type { EmailCampaign } from "@/lib/email-model";
import type { Campaign } from "@/lib/campaigns";
import type { SourceBlock } from "@/lib/insights";

// Dashboard "Overzicht": four key figures in the style of a payments
// dashboard. Label, big number, change against the previous period and a
// sparkline. Only measured data: Mavix's own records and the /api/insights
// sources. Without data a card says so instead of showing a zero.
type Card = { label: string; value: number | null; previous: number | null; series: number[] | null; note: string };
const DAY = 86_400_000;
const nl = new Intl.NumberFormat("nl-NL");

/** Counts per day over the last `days` days (oldest first). */
function daily(times: number[], days = 30, now = Date.now()) {
  const out = new Array(days).fill(0);
  const start = now - days * DAY;
  for (const t of times) if (t >= start && t <= now) out[Math.min(days - 1, Math.floor((t - start) / DAY))]++;
  return out;
}
const inMonth = (t: number, offset: number) => {
  const d = new Date();
  const from = new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
  const to = new Date(d.getFullYear(), d.getMonth() + offset + 1, 1).getTime();
  return t >= from && t < to;
};

function Sparkline({ values, up }: { values: number[]; up: boolean | null }) {
  const max = Math.max(1, ...values);
  const w = 120,
    h = 32;
  const step = w / Math.max(1, values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg className={"ov-spark" + (up === false ? " is-down" : "")} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Change({ value, previous }: { value: number | null; previous: number | null }) {
  if (value == null || previous == null) return <span className="ov-change">Geen vergelijking</span>;
  if (previous === 0) return <span className="ov-change">{value > 0 ? "Nieuw deze periode" : "Gelijk"}</span>;
  const pct = Math.round(((value - previous) / previous) * 100);
  return (
    <span className={"ov-change " + (pct > 0 ? "is-up" : pct < 0 ? "is-down" : "")}>
      {pct > 0 ? "↑" : pct < 0 ? "↓" : ""} {Math.abs(pct)}% <span>t.o.v. vorige periode</span>
    </span>
  );
}

export function Overview({ posts, mails, campaigns }: { posts: Post[]; mails: EmailCampaign[]; campaigns: Campaign[] }) {
  const [blocks, setBlocks] = useState<SourceBlock[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/insights", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setBlocks(d?.blocks || []))
      .catch(() => live && setBlocks([]));
    return () => {
      live = false;
    };
  }, []);

  const cards = useMemo<Card[]>(() => {
    const ms = (s?: string) => (s ? Date.parse(s) : NaN);
    // Posts really published (by Mavix on Instagram, or marked published).
    const published = posts
      .filter((p) => p.status === "published" || p.instagram?.mediaId)
      .map((p) => ms(p.instagram?.publishedAt || p.date))
      .filter(Number.isFinite);
    // Campaigns that are running: content campaigns and planned or sent e-mails.
    const active = [
      ...campaigns.map((c) => ms(c.createdAt)),
      ...mails.filter((m) => m.status === "scheduled" || m.status === "sent" || m.delivery).map((m) => ms(m.delivery?.sentAt || m.createdAt)),
    ].filter(Number.isFinite);
    const metric = (block: string, label: string) => blocks?.find((b) => b.id === block && b.available)?.metrics?.find((m) => m.label === label);
    const reach = metric("search", "Vertoningen");
    const opened = metric("email", "Geopend (indicatie)");
    const clicked = metric("email", "Geklikt");
    const interactions = opened || clicked ? (opened?.value || 0) + (clicked?.value || 0) : null;
    return [
      {
        label: "Vertoningen in Google",
        value: reach?.value ?? null,
        previous: reach?.previous ?? null,
        series: null,
        note: reach ? "Google Search Console, laatste 28 dagen" : "Koppel Google Search Console",
      },
      {
        label: "Geplaatste posts (deze maand)",
        value: published.filter((t) => inMonth(t, 0)).length,
        previous: published.filter((t) => inMonth(t, -1)).length,
        series: daily(published),
        note: "Instagram",
      },
      {
        label: "Campagnes gestart (deze maand)",
        value: active.filter((t) => inMonth(t, 0)).length,
        previous: active.filter((t) => inMonth(t, -1)).length,
        series: daily(active),
        note: "Content-campagnes en geplande of verstuurde e-mails",
      },
      {
        label: "E-mailinteracties",
        value: interactions,
        previous: null,
        series: null,
        note: interactions != null ? "Opens en klikken in e-mails, laatste 30 dagen" : "Verstuur een e-mailcampagne",
      },
    ];
  }, [posts, mails, campaigns, blocks]);

  return (
    <section className="ov" aria-labelledby="ov-title">
      <h2 id="ov-title" className="dash-section-title">
        Overzicht
      </h2>
      <ul className="ov-grid">
        {cards.map((c) => {
          const empty = c.value == null || (c.series && c.value === 0 && c.previous === 0 && c.series.every((v) => v === 0));
          const up = c.value != null && c.previous != null && c.previous > 0 ? c.value >= c.previous : null;
          return (
            <li key={c.label} className="ov-card">
              <span className="ov-label">{c.label}</span>
              {empty ? (
                <>
                  <strong className="ov-value is-empty">Nog geen gegevens</strong>
                  <span className="ov-note">{c.note}</span>
                </>
              ) : (
                <>
                  <strong className="ov-value">{nl.format(c.value!)}</strong>
                  <Change value={c.value} previous={c.previous} />
                  {c.series ? <Sparkline values={c.series} up={up} /> : <span className="ov-note">{c.note}</span>}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
