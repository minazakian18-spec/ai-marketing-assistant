"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { isBrowserDemo } from "@/lib/demo";
import type { GoogleReview } from "@/lib/reviews/google";
import { ReviewStatsView } from "@/components/review/review-stats";
import { PlatformLogo } from "@/components/platform-logo";
import { Retry } from "@/components/retry";

// Insights tabs that read one source each. They load only when their tab is
// open, show measured figures only and explain what is missing otherwise.

type Missing = { title: string; text: string; href: string; cta: string };
function Empty({ m }: { m: Missing }) {
  return (
    <section className="ins-section ins-missing">
      <h2>{m.title}</h2>
      <p className="ins-sub">{m.text}</p>
      <Link href={m.href} className="button secondary">
        {m.cta} <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}
const DEMO: Missing = { title: "Testmodus", text: "In de testmodus haalt Mafix geen gegevens op bij Google. Met een echt account zie je hier alleen gemeten cijfers.", href: "/account/integraties", cta: "Integraties bekijken" };

async function get<T>(url: string): Promise<T> {
  const r = await apiFetch(url);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "De gegevens konden niet worden geladen.");
  return d as T;
}

// ---------------------------------------------------------------- Google Ads

type T = { cost: number; clicks: number; impressions: number; conversions: number; value: number };
type Report = { account: { name: string; currency: string }; period: { from: string; to: string; days: number }; current: T; previous: T };

export function AdsInsights() {
  const demo = isBrowserDemo();
  const [state, setState] = useState<"loading" | "disconnected" | "ready" | "error">(() => (lastAnswer("/api/integrations/google_ads/report") ? "ready" : "loading"));
  const [report, setReport] = useState<Report | null>(() => lastAnswer<Report>("/api/integrations/google_ads/report") ?? null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    if (demo) return;
    return get<{ connected: boolean; status: string; customerId: string | null }>("/api/integrations/google_ads/status")
      .then((s) => {
        if (!s.connected || s.status !== "connected" || !s.customerId) return setState("disconnected");
        return get<Report>("/api/integrations/google_ads/report").then((r) => (setReport(r), setState("ready")));
      })
      .catch((e) => (setError((e as Error).message), setState("error")));
  }, [demo]);
  useEffect(() => void load(), [load]);

  if (demo) return <Empty m={DEMO} />;
  if (state === "disconnected") return <Empty m={{ title: "Google Ads is niet gekoppeld", text: "Koppel je Google Ads-account en kies een advertentieaccount om kosten, klikken en conversies te zien.", href: "/ads", cta: "Google Ads koppelen" }} />;
  if (state === "error")
    return (
      <p className="ins-error" role="alert">
        {error} <Retry onRetry={load} />
      </p>
    );
  if (!report)
    return (
      <div className="ins-skeleton" aria-busy="true" aria-label="Laden">
        <span />
        <span />
      </div>
    );
  const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: report.account.currency || "EUR" });
  const n = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });
  const c = report.current;
  const p = report.previous;
  const ratio = (a: number, b: number) => (b ? a / b : null);
  const rows: { label: string; now: number | null; before: number | null; f: (v: number) => string }[] = [
    { label: "Advertentiekosten", now: c.cost, before: p.cost, f: money.format },
    { label: "Klikken", now: c.clicks, before: p.clicks, f: n.format },
    { label: "Vertoningen", now: c.impressions, before: p.impressions, f: n.format },
    { label: "CTR", now: ratio(c.clicks * 100, c.impressions), before: ratio(p.clicks * 100, p.impressions), f: (v) => n.format(v) + "%" },
    { label: "Gem. CPC", now: ratio(c.cost, c.clicks), before: ratio(p.cost, p.clicks), f: money.format },
    { label: "Conversies", now: c.conversions, before: p.conversions, f: n.format },
    { label: "Kosten per conversie", now: ratio(c.cost, c.conversions), before: ratio(p.cost, p.conversions), f: money.format },
  ];
  // ROAS only when Google Ads reports a conversion value.
  if (c.value > 0 || p.value > 0) rows.push({ label: "ROAS", now: ratio(c.value, c.cost), before: ratio(p.value, p.cost), f: (v) => n.format(v) + "x" });
  return (
    <section className="ins-section" aria-labelledby="ins-ads">
      <h2 id="ins-ads" className="has-logo">
        <PlatformLogo brand="google_ads" size={20} />
        Google Ads
      </h2>
      <p className="ins-sub">
        Gemeten in {report.account.name}, laatste {report.period.days} dagen tegenover de {report.period.days} dagen ervoor. Conversies tellen alle conversieacties uit je account samen.
      </p>
      <dl className="ins-kpis">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.now === null ? "—" : r.f(r.now)}</dd>
            <small>{r.before === null ? "geen vergelijking" : "was " + r.f(r.before)}</small>
          </div>
        ))}
      </dl>
      <Link href="/ads" className="text-link">
        Campagnes en zoektermen bekijken <ArrowRight size={13} aria-hidden="true" />
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------- Reviews

type AllReviews = { reviews: GoogleReview[]; averageRating: number | null; totalReviewCount: number | null; complete: boolean };

export function ReviewInsights() {
  const demo = isBrowserDemo();
  const [state, setState] = useState<"loading" | "disconnected" | "ready" | "error">("loading");
  const [data, setData] = useState<AllReviews | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    if (demo) return;
    return get<{ connected: boolean }>("/api/integrations/google_business/status")
      .then((s) => {
        if (!s.connected) return setState("disconnected");
        return get<AllReviews>("/api/reviews/all").then((d) => (setData(d), setState("ready")));
      })
      .catch((e) => (setError((e as Error).message), setState("error")));
  }, [demo]);
  useEffect(() => void load(), [load]);

  if (demo) return <Empty m={DEMO} />;
  if (state === "disconnected") return <Empty m={{ title: "Google Bedrijfsprofiel is niet gekoppeld", text: "Koppel je bedrijfsprofiel om je score, reviews en reactietijd te volgen.", href: "/account/integraties", cta: "Koppelen" }} />;
  if (state === "error")
    return (
      <p className="ins-error" role="alert">
        {error} <Retry onRetry={load} />
      </p>
    );
  if (!data)
    return (
      <div className="ins-skeleton" aria-busy="true" aria-label="Laden">
        <span />
        <span />
      </div>
    );
  return (
    <section className="ins-section" aria-labelledby="ins-reviews">
      <h2 id="ins-reviews" className="has-logo">
        <PlatformLogo brand="google_reviews" size={20} />
        Reviews
      </h2>
      <p className="ins-sub">Gemeten · Google Bedrijfsprofiel. Alle cijfers komen uit je reviews op Google.</p>
      <ReviewStatsView reviews={data.reviews} googleAverage={data.averageRating} googleTotal={data.totalReviewCount} complete={data.complete} />
      <Link href="/reviews?tab=inbox" className="text-link">
        Reviews beantwoorden <ArrowRight size={13} aria-hidden="true" />
      </Link>
    </section>
  );
}
