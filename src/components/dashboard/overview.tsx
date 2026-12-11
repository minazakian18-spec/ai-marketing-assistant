"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Workspace } from "@/lib/types";
import { campaignSummary, type Campaign } from "@/lib/campaigns";
import type { MarketingCopy } from "@/lib/studio";
import type { SourceBlock } from "@/lib/insights";
import { isBrowserDemo } from "@/lib/demo";
import { monthToDate, unavailableState, type ServerDashboard } from "@/lib/dashboard-overview";

// Dashboard "Overzicht": four key figures. Label, number, change against the
// previous period and a sparkline. Only measured data: Mavix's own records
// and the /api/insights sources. Every card says where its number comes
// from and over which period, and tells a real zero apart from "not
// connected", "still loading" and "temporarily unavailable".
type State = "loading" | "ok" | "zero" | "unavailable";
type Card = {
  id: string;
  label: string;
  value: number | null;
  previous: number | null;
  series: number[] | null;
  /** Data source and period, always shown. */
  source: string;
  /** What a real zero means for this card. */
  zeroNote: string;
  /** Period of the comparison; shown when there is no percentage. */
  compare?: string;
  state: State;
  /** Why there is no number: short title plus the reason from the source. */
  stateTitle?: string;
  reason?: string;
  href?: string;
  cta?: string;
};
const DAY = 86_400_000;
const nl = new Intl.NumberFormat("nl-NL");

/** Counts per day over the last `days` days (oldest first). */
function daily(times: number[], days = 30, now = Date.now()) {
  const out = new Array(days).fill(0);
  const start = now - days * DAY;
  for (const t of times) if (t >= start && t <= now) out[Math.min(days - 1, Math.floor((t - start) / DAY))]++;
  return out;
}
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

function Change({ value, previous, compare }: { value: number | null; previous: number | null; compare?: string }) {
  if (value == null || previous == null) return compare ? <span className="ov-change">{compare}</span> : null;
  const against = compare ? " " + compare : " t.o.v. vorige periode";
  if (previous === 0) return <span className="ov-change">{value > 0 ? "Nieuw" : "Gelijk"}<span>{against}</span></span>;
  const pct = Math.round(((value - previous) / previous) * 100);
  return (
    <span className={"ov-change " + (pct > 0 ? "is-up" : pct < 0 ? "is-down" : "")}>
      {pct > 0 ? "↑" : pct < 0 ? "↓" : ""} {Math.abs(pct)}% <span>{against}</span>
    </span>
  );
}

type OverviewWorkspace = Pick<Workspace, "posts" | "email"> & { copies?: MarketingCopy[]; campaigns?: Campaign[] };

export function Overview({ workspace }: { workspace: OverviewWorkspace }) {
  const [blocks, setBlocks] = useState<SourceBlock[] | null>(null);
  const [server, setServer] = useState<ServerDashboard>({});
  const [fetchedAt, setFetchedAt] = useState<string>("");
  useEffect(() => {
    let live = true;
    // Demo mode has no measured sources; the API would refuse the request.
    if (isBrowserDemo()) {
      setBlocks([]);
      return;
    }
    fetch("/api/insights", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live) return;
        setBlocks(d?.blocks || []);
        setServer(d?.dashboard || {});
        setFetchedAt(d?.generatedAt || "");
      })
      .catch(() => live && setBlocks([]));
    return () => {
      live = false;
    };
  }, []);

  const cards = useMemo<Card[]>(() => {
    const posts = workspace.posts || [];
    const mails = workspace.email?.campaigns || [];
    const campaigns = workspace.campaigns || [];
    const ms = (s?: string) => (s ? Date.parse(s) : NaN);
    const loading = blocks === null;
    const block = (id: string) => blocks?.find((b) => b.id === id);
    const metric = (id: string, label: string) => block(id)?.available ? block(id)?.metrics?.find((m) => m.label === label) : undefined;

    // 1. Reach: impressions in Google search, via Search Console.
    const search = block("search");
    const reach = metric("search", "Vertoningen");
    const reachCard: Card = {
      id: "reach",
      label: "Bereik in Google",
      value: reach?.value ?? null,
      previous: reach?.previous ?? null,
      series: null,
      source: "Google Search Console · laatste 28 dagen",
      zeroNote: "Nog geen vertoningen gemeten in deze periode.",
      compare: reach && reach.previous == null ? "Nog geen vorige periode om mee te vergelijken" : "t.o.v. de 28 dagen ervoor",
      state: loading ? "loading" : reach ? (reach.value === 0 ? "zero" : "ok") : "unavailable",
      ...(!loading && !reach ? { ...unavailableState(search), reason: search?.reason || "Koppel Google Search Console om vertoningen in Google te zien.", href: search?.href || "/account/integraties" } : {}),
    };

    // 2. Posts really published through Mavix (Instagram or Facebook).
    const published = posts
      .filter((p) => p.status === "published" || p.instagram?.mediaId || p.facebook?.postId)
      .map((p) => ms(p.instagram?.publishedAt || p.facebook?.publishedAt || p.date))
      .filter(Number.isFinite);
    const month = monthToDate(published);
    const postsCard: Card = {
      id: "posts",
      label: "Geplaatste posts (deze maand)",
      value: month.value,
      previous: month.previous,
      series: daily(published),
      source: "Via Mavix op Instagram en Facebook · lijn: laatste 30 dagen",
      zeroNote: "Nog niets geplaatst deze maand. Alleen posts die via Mavix zijn geplaatst tellen mee.",
      compare: "t.o.v. dezelfde dagen vorige maand",
      state: month.value === 0 && month.previous === 0 ? "zero" : "ok",
    };

    // 3. Campaigns that are still running: Content Studio campaigns with an
    // open social or e-mail item plus loose e-mails that are scheduled (the
    // definition of /api/insights `dashboard.activeCampaigns`). The server's
    // own count wins once it arrives; the local count covers demo mode and
    // the first render.
    const openCampaigns = campaigns.filter((c) => {
      const s = campaignSummary(workspace, c);
      return s.total > 0 && s.done < s.total;
    }).length;
    const scheduledMails = mails.filter((m) => m.status === "scheduled" && !m.campaignId).length;
    const active = server.activeCampaigns?.value ?? openCampaigns + scheduledMails;
    const activeCard: Card = {
      id: "campaigns",
      label: "Actieve campagnes",
      value: active,
      previous: null,
      series: null,
      source: "Content Studio-campagnes die nog lopen en ingeplande e-mails",
      zeroNote: "Er loopt nu geen campagne en er staat geen e-mail ingepland.",
      compare: active && active === openCampaigns + scheduledMails ? [openCampaigns ? `${openCampaigns} ${openCampaigns === 1 ? "campagne" : "campagnes"}` : "", scheduledMails ? `${scheduledMails} ingeplande ${scheduledMails === 1 ? "e-mail" : "e-mails"}` : ""].filter(Boolean).join(" · ") : undefined,
      state: active === 0 ? "zero" : "ok",
    };

    // 4. E-mail interactions: opens and clicks reported by the provider.
    const email = block("email");
    const opened = metric("email", "Geopend (indicatie)");
    const clicked = metric("email", "Geklikt");
    const interactions = opened || clicked ? (opened?.value || 0) + (clicked?.value || 0) : null;
    const mailCard: Card = {
      id: "email",
      label: "E-mailinteracties",
      value: interactions,
      previous: null,
      series: null,
      source: "E-mailprovider · opens en klikken, laatste 30 dagen",
      zeroNote: "Verstuurde mails zijn nog niet geopend of aangeklikt.",
      compare: interactions != null ? [opened ? `${nl.format(opened.value || 0)} geopend` : "", clicked ? `${nl.format(clicked.value || 0)} geklikt` : ""].filter(Boolean).join(" · ") : undefined,
      state: loading ? "loading" : interactions != null ? (interactions === 0 ? "zero" : "ok") : "unavailable",
      // No sends yet is a different message than a source that cannot be read right now.
      ...(!loading && interactions == null
        ? email?.reasonCode === "temporary"
          ? { stateTitle: "Tijdelijk niet beschikbaar", reason: email.reason || "E-mailresultaten konden niet volledig worden geladen.", href: email.href || "/email", cta: "Bekijken" }
          : { stateTitle: "Nog niets verstuurd", reason: email?.reason || "Nog geen campagne verstuurd via Mavix in de afgelopen 30 dagen.", href: email?.href || "/email?tab=assist", cta: "E-mail maken" }
        : {}),
    };
    return [reachCard, postsCard, activeCard, mailCard];
  }, [workspace, blocks, server]);

  const fetched = fetchedAt ? new Date(fetchedAt).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <section className="ov" aria-labelledby="ov-title">
      <div className="ov-head">
        <h2 id="ov-title" className="dash-section-title">
          Overzicht
        </h2>
        {fetched && <span className="ov-updated">Google en e-mail opgehaald om {fetched}</span>}
      </div>
      <ul className="ov-grid">
        {cards.map((c) => {
          const up = c.value != null && c.previous != null && c.previous > 0 ? c.value >= c.previous : null;
          return (
            <li key={c.id} className={"ov-card is-" + c.state} aria-busy={c.state === "loading" || undefined}>
              <span className="ov-label">{c.label}</span>
              {c.state === "loading" ? (
                <>
                  <span className="ov-value is-empty">
                    <span className="ui-skeleton ov-skeleton" aria-hidden="true" />
                    <span className="sr-only">Laden…</span>
                  </span>
                  <span className="ov-note">{c.source}</span>
                </>
              ) : c.state === "unavailable" ? (
                <>
                  <strong className="ov-value is-empty">{c.stateTitle}</strong>
                  <span className="ov-reason">{c.reason}</span>
                  {c.href && (
                    <Link href={c.href} className="ov-cta">
                      {c.cta}
                    </Link>
                  )}
                  <span className="ov-note">{c.source}</span>
                </>
              ) : (
                <>
                  <strong className="ov-value">{nl.format(c.value!)}</strong>
                  {c.state === "zero" ? <span className="ov-change">{c.zeroNote}</span> : <Change value={c.value} previous={c.previous} compare={c.compare} />}
                  {c.series && c.state !== "zero" ? <Sparkline values={c.series} up={up} /> : null}
                  <span className="ov-note">{c.source}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
