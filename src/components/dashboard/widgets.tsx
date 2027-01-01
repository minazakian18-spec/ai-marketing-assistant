"use client";
// Dashboard blocks. Each block reads measured data only: Mafix's own
// workspace records or an existing endpoint (/api/dashboard, Google
// Analytics, Google Ads, social insights, e-mail stats, inbox). A block tells
// a real zero apart from "loading" and "too little history", never computes a
// percentage it cannot honestly compute, and says so when a number covers
// less than the chosen period. Numbers that do not follow the period are
// marked "nu". Sources that cannot deliver are left out of the grid and
// explained in one line above it (useAbsent, sections.tsx).
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Info } from "lucide-react";
import type { Workspace } from "@/lib/types";
import type { Metric, SourceBlock } from "@/lib/insights";
import { activeCampaignCounts } from "@/lib/insights";
import { unavailableState } from "@/lib/dashboard-overview";
import type { Todo } from "@/lib/dashboard-todos";
import { UNIT_LABEL, buckets, compact, countBuckets, countIn, daysLabel, delta, euro, fmt, fmt1, inRange, isoDay, pct, periodRange, rate, shiftDay, type Period, type Range } from "@/lib/dashboard-metrics";
import { socialTotals } from "@/lib/dashboard-social";
import type { DashboardBlock, KpiCard } from "@/lib/dashboard-layout";
import { blockInfo } from "@/lib/dashboard-layout";
import type { Campaign } from "@/lib/campaigns";
import type { ConversationView } from "@/lib/inbox/shared";
import { listUrl } from "@/lib/inbox/channel-default";
import { AreaChart, Bars, Donut, HBars } from "./charts";
import { useSource, type AdsReport, type EmailStats, type GaReport, type Load } from "./sources";
import type { SocialInsights } from "@/lib/social-analysis";
import { AgentComposer } from "@/components/agent-composer";
import { BrandIcon } from "@/components/brand-icon";
import { contactName } from "@/lib/contact-data";
import { listTime } from "@/components/inbox/format";
import { useAgent } from "@/components/agent/agent-provider";

// ---------- Shared context ----------
export type InsightsData = { blocks: SourceBlock[]; generatedAt: string; dashboard?: { activeCampaigns?: { value: number } } };
type DashWorkspace = Pick<Workspace, "posts" | "email" | "contacts"> & { campaigns?: Campaign[] };
export type DashContext = {
  period: Period;
  range: Range;
  data: DashWorkspace;
  insights: Load<InsightsData>;
  /** Connection status per provider ("unknown" while loading). */
  status: (provider: string) => string;
  unread: number | null;
  unreadState: "demo" | "loading" | "ok" | "error";
  /** The list of connections did not load: no endless loading blocks. */
  unreachable: boolean;
  todos: Todo[];
  planned: { id: string; title: string; at: string; source: string; href: string }[];
  /** Block ids on the dashboard; providers are only read for visible blocks. */
  visible: Set<string>;
};
const Ctx = createContext<DashContext | null>(null);
export const DashProvider = Ctx.Provider;
const useDash = () => useContext(Ctx)!;

const whole = (n: number | null) => (n === null ? "—" : Math.round(n) + "%");
const ms = (s?: string) => (s ? Date.parse(s) : NaN);
const block = (c: DashContext, id: string) => (c.insights.state === "ok" ? c.insights.data.blocks.find((b) => b.id === id) : undefined);
const metricOf = (b: SourceBlock | undefined, label: string) => (b?.available ? b.metrics?.find((m) => m.label === label) : undefined);
const waiting = (c: DashContext) => c.insights.state === "loading" || c.insights.state === "idle";

// ---------- Provider reads (shared, cached) ----------
type Read<T> = { load: Load<T>; connected: boolean; known: boolean };
/** Without the list of connections nothing can be read: say so instead of loading on. */
function reachable<T>(read: Read<T>, unreachable: boolean): Read<T> {
  return unreachable ? { load: { state: "error", status: 0, message: "" }, connected: true, known: true } : read;
}
const busy = (r: Read<unknown>) => !r.known || (r.connected && (r.load.state === "loading" || r.load.state === "idle"));
function useGa() {
  const c = useDash();
  const need = ["website", "sources", "pages", "overview"].some((id) => c.visible.has(id));
  const connected = c.status("google_analytics") === "connected";
  return reachable({ load: useSource<GaReport>("/api/integrations/google_analytics/report", need && connected), connected, known: c.status("google_analytics") !== "unknown" }, c.unreachable);
}
function useAds() {
  const c = useDash();
  const need = c.visible.has("ads") || c.visible.has("overview");
  const connected = c.status("google_ads") === "connected";
  // Google Ads gives at most three years at once.
  const url = `/api/integrations/google_ads/report?from=${c.range.from ?? shiftDay(c.range.to, -1094)}&to=${c.range.to}`;
  return reachable({ load: useSource<AdsReport>(url, need && connected), connected, known: c.status("google_ads") !== "unknown" }, c.unreachable);
}
function useSocial() {
  const c = useDash();
  const need = c.visible.has("channels") || c.visible.has("overview");
  const connected = c.status("instagram") === "connected" || c.status("facebook") === "connected";
  return reachable({ load: useSource<SocialInsights>("/api/social/insights", need && connected), connected, known: c.status("instagram") !== "unknown" }, c.unreachable);
}

// ---------- Sources that cannot deliver ----------
export type Absent = { connect: boolean; text: string; href: string; cta: string };
/** Why a results block has nothing to show; such a block is left out of the grid. */
export function useAbsent(): Partial<Record<DashboardBlock, Absent>> {
  const c = useDash();
  const ga = useGa(), ads = useAds(), social = useSocial();
  const out: Partial<Record<DashboardBlock, Absent>> = {};
  const provider = (ids: DashboardBlock[], r: Read<unknown>) => {
    for (const id of ids) {
      if (r.known && !r.connected) out[id] = { connect: true, text: "nog niet gekoppeld", href: "/account/integraties", cta: "Koppelen" };
      else if (r.load.state === "error")
        out[id] = r.load.status === 409 ? { connect: false, text: "er is een keuze of een nieuwe koppeling nodig.", href: "/account/integraties", cta: "Bekijken" } : { connect: false, text: "de cijfers konden nu niet worden opgehaald. Probeer het later opnieuw.", href: "/account/integraties", cta: "Koppeling bekijken" };
    }
  };
  provider(["website", "sources", "pages"], ga);
  provider(["ads"], ads);
  provider(["channels"], social);
  if (!out.channels && social.load.state === "ok" && !socialTotals(social.load.data, c.range)) {
    const broken = [social.load.data.instagram, social.load.data.facebook].find((x) => x.state === "error");
    out.channels = broken ? { connect: false, text: broken.message || "Meta gaf geen antwoord.", href: "/account/integraties", cta: "Bekijken" } : { connect: true, text: "nog niet gekoppeld", href: "/account/integraties", cta: "Koppelen" };
  }
  for (const id of ["reviews", "search", "email"] as const) {
    if (c.insights.state === "demo") out[id] = { connect: false, text: "", href: "", cta: "" };
    else if (c.insights.state === "error") out[id] = { connect: false, text: "de cijfers konden nu niet worden opgehaald. Probeer het later opnieuw.", href: blockHref[id], cta: "Openen" };
    else if (c.insights.state === "ok") {
      const b = block(c, id);
      // E-mail without campaigns still shows who is subscribed and what is planned.
      if (b?.available || (id === "email" && b?.reasonCode === "no_measurements")) continue;
      const s = unavailableState(b);
      out[id] = { connect: s.cta === "Koppelen", text: b?.reason || s.stateTitle, href: b?.href || "/account/integraties", cta: b?.reasonCode === "no_measurements" ? "Bekijken" : s.cta };
    }
  }
  return out;
}
const blockHref = { reviews: "/reviews", search: "/seo", email: "/email" } as const;

// ---------- Building blocks ----------
function Change({ value, previous, higherIsBetter = true }: { value: number | null | undefined; previous: number | null | undefined; higherIsBetter?: boolean }) {
  const d = delta(value, previous, higherIsBetter);
  if (!d) return null;
  return (
    <span className={"dv-change " + (d.good === true ? "is-good" : d.good === false ? "is-bad" : "")} title="Vergeleken met de periode ervoor">
      {d.direction === "up" ? "↑" : d.direction === "down" ? "↓" : "→"} {fmt1(Math.abs(d.pct))}%
    </span>
  );
}

function Tip({ text }: { text: string }) {
  return (
    <span className="dv-tip" tabIndex={0} role="img" aria-label={text} data-tip={text}>
      <Info size={13} aria-hidden="true" />
    </span>
  );
}

/** `aside`: only when a block covers other days than the chosen period, or a count. */
function Frame({ title, source, aside, href, children, className = "" }: { title: string; source?: string; aside?: ReactNode; href?: string; children: ReactNode; className?: string }) {
  return (
    <section className={"dv-card " + className} aria-label={title}>
      <header className="dv-head">
        <h3 title={source}>{href ? <Link href={href}>{title}</Link> : title}</h3>
        {aside && <span className="dv-aside">{aside}</span>}
      </header>
      <div className="dv-body">{children}</div>
    </section>
  );
}
const Skeleton = ({ rows = 2 }: { rows?: number }) => (
  <div aria-busy="true" className="dv-skeleton">
    <span className="sr-only">Laden…</span>
    {Array.from({ length: rows }, (_, i) => <span key={i} className="ui-skeleton" />)}
  </div>
);

/** `now`: a state of this moment that does not change with the period. */
function Stat({ label, value, previous, display, higherIsBetter, tip, now, note }: { label: string; value: number | null | undefined; previous?: number | null; display?: string; higherIsBetter?: boolean; tip?: string; now?: boolean; note?: string }) {
  return (
    <div className="dv-stat">
      <span className="dv-stat-label">{label}{tip && <Tip text={tip} />}</span>
      <span className="dv-stat-line">
        <strong>{value == null ? "—" : display ?? fmt(value)}</strong>
        {now ? <small>nu</small> : <Change value={value} previous={previous} higherIsBetter={higherIsBetter} />}
      </span>
      {note && <small>{note}</small>}
    </div>
  );
}

// ---------- Key figures ----------
type Kpi = { state: "ok" | "loading" | "missing"; value?: number; previous?: number | null; display?: string; higherIsBetter?: boolean; now?: boolean; note?: string; href: string };

/** Posts that went out and campaigns that were sent. */
const publishedAt = (c: DashContext) => [
  ...(c.data.posts || [])
    .filter((p) => p.status === "published" || p.instagram?.mediaId || p.facebook?.postId)
    .map((p) => ms(p.instagram?.publishedAt || p.facebook?.publishedAt || p.date)),
  ...(c.data.email?.campaigns || []).filter((m) => m.status === "sent").map((m) => ms(m.delivery?.sentAt || m.date)),
];
/** Google's days differ from the chosen ones: a delay, or before its memory. */
const searchDaysLabel = (c: DashContext, b: SourceBlock | undefined) =>
  b?.range && (b.range.start !== c.range.from || b.range.end !== c.range.to) ? daysLabel(b.range.start, b.range.end) : "";

export function useKpis(): Record<KpiCard, Kpi> {
  const c = useDash();
  const ga = useGa(), ads = useAds(), social = useSocial();
  const published = countIn(publishedAt(c), c.range);
  const reviews = block(c, "reviews"), search = block(c, "search"), email = block(c, "email");
  const contacts = c.data.contacts || [];
  const active = c.insights.state === "ok" && c.insights.data.dashboard?.activeCampaigns ? c.insights.data.dashboard.activeCampaigns.value : activeCampaignCounts(c.data.campaigns || [], c.data.posts || [], c.data.email?.campaigns || []).total;
  const provider = <T,>(r: Read<T>, href: string, ok: (d: T) => Kpi): Kpi =>
    busy(r) ? { state: "loading", href } : !r.connected ? { state: "missing", note: "Koppelen", href: "/account/integraties" } : r.load.state === "ok" ? ok(r.load.data) : { state: "missing", note: "Niet beschikbaar", href };
  const measured = (b: SourceBlock | undefined, m: Metric | undefined, href: string, extra: Partial<Kpi>): Kpi => {
    if (waiting(c)) return { state: "loading", href };
    if (m?.value != null) return { state: "ok", value: m.value, previous: m.previous, href, ...extra };
    const known = c.insights.state === "ok" && !b?.available;
    return { state: "missing", note: known && unavailableState(b).cta === "Koppelen" ? "Koppelen" : known && b?.reasonCode === "no_measurements" ? "Geen gegevens" : "Niet beschikbaar", href: b?.href || href };
  };
  const clicks = metricOf(search, "Klikken");
  const opened = metricOf(email, "Geopend (indicatie)"), delivered = metricOf(email, "Afgeleverd");
  const openRate = rate(opened?.value, delivered?.value);
  const rating = metricOf(reviews, "Gemiddelde score");
  return {
    visitors: provider(ga, "/inzichten", (d) => ({ state: "ok", value: d.users.value, previous: d.users.previous, note: "laatste 28 dagen", href: "/inzichten" })),
    reach: provider(social, "/social", (d) => {
      const t = socialTotals(d, c.range);
      if (!t) return { state: "missing", note: "Niet beschikbaar", href: "/social" };
      return t.reach === null ? { state: "missing", note: t.reachAllowed ? "Nog niet gemeten" : "Toestemming van Meta nodig", href: "/social" } : { state: "ok", value: t.reach, previous: t.previousReach, note: t.reachNote, href: "/social" };
    }),
    rating: measured(reviews, rating, "/reviews", { display: rating?.value != null ? fmt1(rating.value) : undefined, now: true }),
    unread: c.unreadState === "loading" ? { state: "loading", href: "/inbox" } : c.unread == null ? { state: "missing", note: "Niet beschikbaar", href: "/inbox" } : { state: "ok", value: c.unread, now: true, href: "/inbox" },
    published: { state: "ok", value: published.value, previous: published.previous, href: "/calendar" },
    campaigns: { state: "ok", value: active, now: true, href: "/studio" },
    clicks: measured(search, clicks, "/seo", { note: searchDaysLabel(c, search) }),
    adspend: provider(ads, "/ads", (d) => ({ state: "ok", value: d.current.cost, previous: d.previous.cost, display: euro(d.current.cost), higherIsBetter: false, href: "/ads" })),
    openrate: measured(email, openRate == null ? undefined : { label: "", value: openRate, previous: rate(opened?.previous, delivered?.previous) }, "/email", { display: whole(openRate) }),
    contacts: { state: "ok", value: contacts.length, now: true, href: "/contacten" },
  };
}

/** One key figure: name, number, change. */
export function KpiValue({ kpi: k, label }: { kpi: Kpi; label: string }) {
  return (
    <Link href={k.href} className="dv-kpi-link">
      <span className="dv-kpi-label">{label}</span>
      <span className="dv-kpi-line">
        {k.state === "loading" ? (
          <span className="ui-skeleton dv-kpi-skel" aria-label="Laden" />
        ) : k.state === "missing" ? (
          <span className={"dv-kpi-none" + (k.note === "Koppelen" ? " is-link" : "")}>{k.note}</span>
        ) : (
          <>
            <strong>{k.display ?? compact(k.value!)}</strong>
            {k.now ? <small>nu</small> : <Change value={k.value} previous={k.previous} higherIsBetter={k.higherIsBetter ?? true} />}
          </>
        )}
      </span>
      {k.state === "ok" && k.note && <small>{k.note}</small>}
    </Link>
  );
}

// ---------- Website (Google Analytics) ----------
const GA_DAYS = "laatste 28 dagen";
function WebsiteWidget() {
  const ga = useGa();
  const d = ga.load.state === "ok" ? ga.load.data : null;
  return (
    <Frame title="Websitebezoekers" source="Google Analytics, actieve gebruikers per week" aside={GA_DAYS} href="/inzichten">
      {!d ? <Skeleton rows={3} /> : (
        <>
          <div className="dv-stats">
            <Stat label="Bezoekers" value={d.users.value} previous={d.users.previous} />
            <Stat label="Sessies" value={d.sessions.value} previous={d.sessions.previous} />
            <Stat label="Nieuwe bezoekers" value={d.newUsers.value} previous={d.newUsers.previous} />
            <Stat label="Conversies" value={d.keyEvents.value} previous={d.keyEvents.previous} tip="Belangrijke gebeurtenissen (key events) in Google Analytics" />
          </div>
          {d.weeks.length > 1 ? (
            <AreaChart name="Bezoekers en sessies per week" labels={d.weeks.map((w) => "wk " + w.week.slice(-2).replace(/^0/, ""))} series={[{ label: "Bezoekers", values: d.weeks.map((w) => w.users) }, { label: "Sessies", values: d.weeks.map((w) => w.sessions) }]} format={compact} />
          ) : <p className="dv-muted">Te weinig historie voor een grafiek.</p>}
        </>
      )}
    </Frame>
  );
}

const CHANNEL_NL: Record<string, string> = { "Organic Search": "Organisch zoeken", Direct: "Direct", "Organic Social": "Social (organisch)", Referral: "Verwijzingen", "Paid Search": "Betaald zoeken", Email: "E-mail", "Paid Social": "Social (betaald)", Unassigned: "Onbekend", Display: "Display", "Organic Video": "Video" };
function SourcesWidget() {
  const ga = useGa();
  const items = ga.load.state === "ok" ? ga.load.data.channels.filter((x) => x.sessions > 0).slice(0, 6).map((x) => ({ label: CHANNEL_NL[x.name] || x.name, value: x.sessions })) : null;
  return (
    <Frame title="Verkeersbronnen" source="Google Analytics, sessies per kanaal" aside={GA_DAYS} href="/inzichten">
      {!items ? <Skeleton /> : items.length ? <Donut name="Sessies per bron" items={items} format={compact} center={compact(items.reduce((s, i) => s + i.value, 0))} /> : <p className="dv-muted">Nog geen bezoek gemeten.</p>}
    </Frame>
  );
}

function PagesWidget() {
  const ga = useGa();
  const pages = ga.load.state === "ok" ? ga.load.data.pages : null;
  return (
    <Frame title="Meest bezochte pagina's" source="Google Analytics, paginaweergaven" aside={GA_DAYS} href="/inzichten">
      {!pages ? <Skeleton rows={4} /> : pages.length ? <HBars items={pages.slice(0, 6).map((p) => ({ label: p.path === "/" ? "Homepage" : p.path, value: p.views, hint: p.path }))} format={compact} /> : <p className="dv-muted">Nog geen weergaven gemeten.</p>}
    </Frame>
  );
}

// ---------- SEO (Search Console via /api/dashboard) ----------
function SearchWidget() {
  const c = useDash();
  const b = block(c, "search");
  return (
    <Frame title="Zoekresultaten in Google" source="Google Search Console. Google loopt ongeveer 3 dagen achter en bewaart 16 maanden." aside={searchDaysLabel(c, b)} href="/seo">
      {!b?.available ? <Skeleton rows={3} /> : (() => {
        const clicks = metricOf(b, "Klikken"), imps = metricOf(b, "Vertoningen");
        const series = b.series || [];
        const shown = series.filter((r) => r.position).reduce((s, r) => s + r.impressions, 0);
        const position = shown ? series.reduce((s, r) => s + (r.position || 0) * r.impressions, 0) / shown : null;
        const ctr = rate(clicks?.value, imps?.value);
        const chart = b.range ? buckets(b.range.start, b.range.end) : null;
        const values = chart?.keys.map(() => 0) ?? [];
        if (chart) for (const r of series) if (chart.at(r.date) >= 0) values[chart.at(r.date)] += r.clicks;
        return (
          <>
            <div className="dv-stats">
              <Stat label="Klikken" value={clicks?.value} previous={clicks?.previous} />
              <Stat label="Vertoningen" value={imps?.value} previous={imps?.previous} />
              <Stat label="Klikt door" value={ctr} previous={rate(clicks?.previous, imps?.previous)} display={ctr == null ? undefined : pct(ctr)} tip="CTR: klikken gedeeld door vertoningen" />
              <Stat label="Gem. positie" value={position == null ? null : Math.round(position * 10) / 10} display={position == null ? undefined : fmt1(position)} tip="Gewogen naar vertoningen; lager is beter" />
            </div>
            {chart && series.length > 1 && values.length > 1 && <AreaChart name={"Klikken " + UNIT_LABEL[chart.unit]} labels={chart.labels} series={[{ label: "Klikken " + UNIT_LABEL[chart.unit], values }]} format={compact} />}
          </>
        );
      })()}
    </Frame>
  );
}

// ---------- Social media ----------
function SocialWidget() {
  const c = useDash();
  const s = useSocial();
  const t = s.load.state === "ok" ? socialTotals(s.load.data, c.range) : null;
  return (
    <Frame title="Social media" source="Instagram en Facebook, gemeten door Meta" aside={t?.note} href="/social">
      {!t ? <Skeleton rows={3} /> : (
        <>
          <div className="dv-stats">
            <Stat label="Volgers" value={t.followers} now />
            <Stat label="Posts" value={t.posts} previous={t.previousPosts} />
            <Stat label="Interacties" value={t.interactions} previous={t.previousInteractions} tip="Likes, reacties en shares op posts uit deze periode" />
            <Stat label="Bereik" value={t.reach} previous={t.previousReach} note={t.reachNote} tip={t.reachAllowed ? "Bereik volgens Meta; op Instagram alleen voor de nieuwste 20 posts" : "Bereik vraagt een extra toestemming van Meta"} />
          </div>
          {t.channels.length > 1 && t.interactions > 0 && (
            <div>
              <p className="dv-caption">Interacties per kanaal</p>
              <HBars items={t.channels.map((x) => ({ label: x.name, value: x.interactions }))} format={compact} />
            </div>
          )}
          {!t.posts && <p className="dv-muted">Geen posts geplaatst in deze periode.</p>}
        </>
      )}
    </Frame>
  );
}

// ---------- Google reviews ----------
function ReviewsWidget() {
  const c = useDash();
  const b = block(c, "reviews");
  const avg = metricOf(b, "Gemiddelde score"), total = metricOf(b, "Reviews in totaal"), fresh = metricOf(b, "Nieuwe reviews"), open = metricOf(b, "Onbeantwoord");
  return (
    <Frame title="Google-reviews" source="Google Bedrijfsprofiel" href="/reviews">
      {!b?.available ? <Skeleton rows={2} /> : (
        <div className="dv-stats is-2">
          <Stat label="Score" value={avg?.value} display={avg?.value == null ? undefined : fmt1(avg.value)} now />
          <Stat label="Totaal" value={total?.value} now />
          <Stat label="Nieuw" value={fresh?.value} previous={fresh?.previous} note={fresh?.note} />
          <Stat label="Onbeantwoord" value={open?.value} now note={open?.note} />
        </div>
      )}
    </Frame>
  );
}

// ---------- Google Ads ----------
function AdsWidget() {
  const ads = useAds();
  const d = ads.load.state === "ok" ? ads.load.data : null;
  return (
    <Frame title="Google Ads" source="Google Ads, kosten in de valuta van het account" href="/ads">
      {!d ? <Skeleton rows={3} /> : (() => {
        const cur = d.current, prev = d.previous;
        const money = (n: number, digits = 0) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: d.account.currency || "EUR", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
        const ctr = rate(cur.clicks, cur.impressions);
        const cpc = cur.clicks ? cur.cost / cur.clicks : null;
        const cpa = cur.conversions ? cur.cost / cur.conversions : null;
        return (
          <>
            <div className="dv-stats">
              <Stat label="Kosten" value={cur.cost} previous={prev.cost} display={money(cur.cost)} higherIsBetter={false} />
              <Stat label="Klikken" value={cur.clicks} previous={prev.clicks} />
              <Stat label="Conversies" value={cur.conversions} previous={prev.conversions} display={fmt1(cur.conversions)} />
              <Stat label="Klikt door" value={ctr} previous={rate(prev.clicks, prev.impressions)} display={ctr == null ? undefined : pct(ctr)} />
              <Stat label="Per klik" value={cpc} previous={prev.clicks ? prev.cost / prev.clicks : null} display={cpc == null ? undefined : money(cpc, 2)} higherIsBetter={false} />
              <Stat label="Per conversie" value={cpa} previous={prev.conversions ? prev.cost / prev.conversions : null} display={cpa == null ? undefined : money(cpa, 2)} higherIsBetter={false} />
            </div>
            {d.weeks.length > 1 && <AreaChart name="Kosten" labels={d.weeks.map((w) => (w.week.length === 10 ? w.week.slice(8, 10) + "-" + w.week.slice(5, 7) : w.week.slice(5)))} series={[{ label: "Kosten", values: d.weeks.map((w) => w.cost) }]} format={(n) => money(n)} />}
            {d.campaigns.length > 0 && (
              <table className="dv-table">
                <thead><tr><th>Campagne</th><th>Kosten</th><th>Klikken</th><th>Conv.</th></tr></thead>
                <tbody>
                  {d.campaigns.slice(0, 5).map((x) => (
                    <tr key={x.id}><td title={x.name}>{x.name}</td><td>{money(x.cost)}</td><td>{fmt(x.clicks)}</td><td>{fmt1(x.conversions)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        );
      })()}
    </Frame>
  );
}

// ---------- E-mail ----------
function EmailWidget() {
  const c = useDash();
  const b = block(c, "email");
  const stats = useSource<EmailStats>("/api/email/stats", c.visible.has("email") && !!b?.available);
  const campaigns = c.data.email?.campaigns || [];
  const scheduled = campaigns.filter((x) => x.status === "scheduled").length;
  const subscribed = (c.data.contacts || []).filter((x) => x.newsletter?.status === "subscribed" || x.status === "Ingeschreven").length;
  const sent = metricOf(b, "Verstuurd"), delivered = metricOf(b, "Afgeleverd"), opened = metricOf(b, "Geopend (indicatie)"), clicked = metricOf(b, "Geklikt");
  const opens = rate(opened?.value, delivered?.value), clicks = rate(clicked?.value, delivered?.value);
  const recent = stats.state === "ok" ? stats.data.items.filter((x) => inRange(ms(x.sentAt), c.range)).sort((x, y) => y.sentAt.localeCompare(x.sentAt)).slice(0, 4) : [];
  return (
    <Frame title="E-mailmarketing" source="E-mailprovider (afleveringen, opens, klikken) en Mafix" href="/email">
      {waiting(c) ? <Skeleton rows={2} /> : (
        <>
          {b?.available ? (
            <div className="dv-stats is-3">
              <Stat label="Verstuurd" value={sent?.value} previous={sent?.previous} />
              <Stat label="Geopend" value={opens} previous={rate(opened?.previous, delivered?.previous)} display={whole(opens)} tip="Indicatie: sommige e-mailprogramma's melden opens niet of automatisch" />
              <Stat label="Geklikt" value={clicks} previous={rate(clicked?.previous, delivered?.previous)} display={whole(clicks)} />
            </div>
          ) : <p className="dv-muted">Geen campagne verstuurd in deze periode.</p>}
          {recent.length > 0 && (
            <table className="dv-table">
              <thead><tr><th>Campagne</th><th>Geopend</th><th>Geklikt</th></tr></thead>
              <tbody>
                {recent.map((x, i) => {
                  const mail = campaigns.find((k) => k.id === x.campaignId);
                  const o = rate(x.opened, x.sent), k = rate(x.clicked, x.sent);
                  return (
                    <tr key={x.campaignId + i}>
                      <td title={fmt(x.sent) + " verstuurd"}>{mail?.title || mail?.subject || "Campagne"}</td>
                      <td>{whole(o)}</td>
                      <td>{whole(k)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="dv-muted">Nu {fmt(subscribed)} ingeschreven en {fmt(scheduled)} {scheduled === 1 ? "campagne" : "campagnes"} ingepland.</p>
        </>
      )}
    </Frame>
  );
}

// ---------- Content Studio (Mafix's own records) ----------
function ContentWidget() {
  const c = useDash();
  const posts = c.data.posts || [], mails = c.data.email?.campaigns || [];
  const made = countIn([...posts, ...mails].map((x) => ms(x.createdAt)), c.range);
  const social = countIn(posts.map((p) => ms(p.createdAt)), c.range).value, mail = made.value - social;
  const by = (s: string) => [...posts, ...mails].filter((x) => x.status === s).length;
  const done = publishedAt(c);
  const published = countIn(done, c.range);
  const chart = countBuckets(done, c.range);
  return (
    <Frame title="Content Studio" source="Mafix, posts en e-mails" href="/studio">
      <div className="dv-stats">
        <Stat label="Gemaakt" value={made.value} previous={made.previous} tip={`${fmt(social)} voor social media en ${fmt(mail)} ${mail === 1 ? "e-mail" : "e-mails"}`} />
        <Stat label="Gepubliceerd" value={published.value} previous={published.previous} />
        <Stat label="Wacht op akkoord" value={by("draft")} now />
        <Stat label="Goedgekeurd" value={by("approved")} now />
        <Stat label="Ingepland" value={by("scheduled")} now />
      </div>
      {published.value > 0 && chart.values.length > 1 && (
        <div>
          <p className="dv-caption">Gepubliceerd {UNIT_LABEL[chart.unit]}</p>
          <Bars name={"Gepubliceerd " + UNIT_LABEL[chart.unit]} values={chart.values} labels={chart.labels} />
        </div>
      )}
    </Frame>
  );
}

// ---------- Planning ----------
function PlanningWidget() {
  const { planned } = useDash();
  return (
    <Frame title="Aankomende planning" source="Mafix-contentkalender" aside="komende 7 dagen" href="/calendar">
      {planned.length ? (
        <ul className="dv-list">
          {planned.slice(0, 5).map((i) => (
            <li key={i.id}>
              <Link href={i.href}>
                <time dateTime={i.at}>{new Date(i.at).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}</time>
                <span>{i.title}</span>
                <em>{i.source}</em>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="dv-muted">Er staat niets ingepland. <Link href="/studio/maken">Content maken</Link></p>}
    </Frame>
  );
}

// ---------- Inbox, contacts ----------
type InboxAnswer = { conversations: ConversationView[]; channels: { channel: string; state: string }[] };
function InboxWidget() {
  const c = useDash();
  const list = useSource<InboxAnswer>(listUrl("reply", "newest"), c.visible.has("inbox"));
  const linked = list.state === "ok" && (list.data.channels || []).some((x) => x.channel !== "gmail" && x.state !== "not_connected");
  const open = list.state === "ok" ? (list.data.conversations || []).slice(0, 5) : [];
  return (
    <Frame title="Inbox" source="Gesprekken die op je antwoord wachten" aside={c.unread ? `${fmt(c.unread)} ongelezen` : undefined} href="/inbox">
      {list.state === "loading" || list.state === "idle" ? <Skeleton rows={3} />
        : list.state === "demo" ? <p className="dv-muted">In de testmodus staan er voorbeeldgesprekken in je Inbox. <Link href="/inbox">Bekijken</Link></p>
        : list.state === "error" ? <p className="dv-muted">De gesprekken konden nu niet worden geladen. <Link href="/inbox">Naar Inbox</Link></p>
        : open.length ? (
          <ul className="dv-list is-people">
            {open.map((x) => (
              <li key={x.id}>
                <Link href={"/inbox?gesprek=" + x.id}>
                  <BrandIcon brand={x.channel} size={15} />
                  <span><strong>{x.contact.name}</strong> {x.preview}</span>
                  <time dateTime={x.lastMessageAt}>{listTime(x.lastMessageAt)}</time>
                </Link>
              </li>
            ))}
          </ul>
        ) : linked ? <p className="dv-muted">Er wacht niemand op je antwoord.</p> : <p className="dv-muted">Nog geen kanaal gekoppeld. <Link href="/account/integraties">Koppelen</Link></p>}
    </Frame>
  );
}
function ContactsWidget() {
  const c = useDash();
  const all = c.data.contacts || [];
  const n = countIn(all.map((x) => ms(x.createdAt)), c.range);
  const latest = all.filter((x) => x.createdAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  return (
    <Frame title="Contacten" source="Mafix-contacten" href="/contacten">
      <div className="dv-stats is-2">
        <Stat label="Totaal" value={all.length} now />
        <Stat label="Nieuw" value={n.value} previous={n.previous} />
      </div>
      {latest.length > 0 && (
        <div>
          <p className="dv-caption">Laatst toegevoegd</p>
          <ul className="dv-plain">
            {latest.map((x) => (
              <li key={x.id}>
                <span>{contactName(x)}</span>
                <time dateTime={x.createdAt}>{new Date(x.createdAt).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Frame>
  );
}

// ---------- Attention required ----------
function AttentionWidget() {
  const c = useDash();
  const open = c.todos.filter((t) => !t.done);
  const list = [...open.filter((t) => t.urgent), ...open.filter((t) => !t.urgent)].slice(0, 5);
  // Only on a phone: messages and reviews that wait for an answer. On a
  // computer their own blocks show this next to the list.
  const reviews = metricOf(block(c, "reviews"), "Onbeantwoord")?.value ?? 0;
  const answers = [
    { id: "unread", n: c.unread ?? 0, one: "ongelezen gesprek", many: "ongelezen gesprekken", href: "/inbox" },
    { id: "reviews", n: reviews, one: "review zonder antwoord", many: "reviews zonder antwoord", href: "/reviews?tab=inbox" },
  ].filter((w) => w.n > 0);
  return (
    <Frame title="Aandacht nodig">
      {list.length || answers.length ? (
        <ul className="dv-attn">
          {answers.map((w) => (
            <li key={w.id} className="mb-only">
              <Link href={w.href}>
                <span>{fmt(w.n)} {w.n === 1 ? w.one : w.many}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
          {list.map((t) => (
            <li key={t.id} className={t.urgent ? "is-urgent" : ""}>
              <Link href={t.href}>
                {t.urgent && <AlertTriangle size={15} aria-hidden="true" />}
                <span className={t.wide ? "mb-only" : ""}>{t.title}</span>
                {t.wide && <span className="mb-hide">{t.wide}</span>}
                <small className="mb-hide">{t.detail}</small>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {!list.length && <p className={"dv-muted" + (answers.length ? " mb-hide" : "")}>Alles is bijgewerkt.</p>}
    </Frame>
  );
}

function AgentWidget() {
  const { ask, busy } = useAgent();
  return (
    <Frame title="Vraag Mafix" href="/agent">
      <AgentComposer size="compact" busy={busy} attachments={false} onSubmit={(text) => ask(text)} placeholder="Vraag Mafix iets…" />
    </Frame>
  );
}

const WIDGETS: Record<Exclude<DashboardBlock, "overview">, () => ReactNode> = {
  todos: AttentionWidget, planning: PlanningWidget, inbox: InboxWidget,
  channels: SocialWidget, reviews: ReviewsWidget, email: EmailWidget, search: SearchWidget,
  website: WebsiteWidget, sources: SourcesWidget, pages: PagesWidget, ads: AdsWidget,
  content: ContentWidget, contacts: ContactsWidget, agent: AgentWidget,
};
export function Widget({ id }: { id: Exclude<DashboardBlock, "overview"> }) {
  const Content = WIDGETS[id];
  return <Content />;
}
/** While customising: a block whose source cannot deliver yet still has its place. */
export const AbsentWidget = ({ id, absent }: { id: DashboardBlock; absent: Absent }) => (
  <Frame title={blockInfo(id).label}>
    <p className="dv-muted">{absent.connect ? "Nog niet gekoppeld. Dit blok verschijnt zodra de koppeling er is." : "Er zijn nu geen cijfers. Dit blok verschijnt zodra ze er zijn."}</p>
  </Frame>
);
