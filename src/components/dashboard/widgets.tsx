"use client";
// Dashboard widgets. Each widget reads measured data only: Mafix's own
// workspace records or an existing endpoint (/api/dashboard, Google
// Analytics, Google Ads, social insights, e-mail stats, inbox). A widget
// always tells a real zero apart from "not connected", "loading", "failed"
// and "too little history", and never computes a percentage it cannot
// honestly compute. Source and period sit in a compact secondary label.
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Info, Megaphone, MessageSquare, MousePointerClick, MailOpen, Plug, Radio, Send, Star, UserPlus, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Workspace } from "@/lib/types";
import type { SourceBlock } from "@/lib/insights";
import { activeCampaignCounts } from "@/lib/insights";
import { unavailableState } from "@/lib/dashboard-overview";
import type { Todo } from "@/lib/dashboard-todos";
import { countIn, compact, dailyBuckets, delta, euro, fmt, fmt1, pct, periodRange, rate, isoDay, periodLabel, type PeriodId } from "@/lib/dashboard-metrics";
import { KPI_CARDS, type KpiCard } from "@/lib/dashboard-layout";
import type { Campaign } from "@/lib/campaigns";
import { AreaChart, Bars, Donut, HBars, Sparkline } from "./charts";
import { useSource, type AdsReport, type EmailStats, type GaReport, type Load } from "./sources";
import type { SocialInsights } from "@/lib/social-analysis";
import { AgentComposer } from "@/components/agent-composer";
import { useMobile } from "@/components/mobile/use-mobile";
import { useAgent } from "@/components/agent/agent-provider";

// ---------- Shared context ----------
export type InsightsData = { blocks: SourceBlock[]; generatedAt: string; dashboard?: { activeCampaigns?: { value: number } } };
type DashWorkspace = Pick<Workspace, "posts" | "email" | "contacts"> & { campaigns?: Campaign[] };
export type DashContext = {
  period: PeriodId;
  data: DashWorkspace;
  insights: Load<InsightsData>;
  /** Connection status per provider ("unknown" while loading). */
  status: (provider: string) => string;
  unread: number | null;
  unreadState: "demo" | "loading" | "ok" | "error";
  /** The list of connections did not load: no endless loading blocks. */
  unreachable: boolean;
  todos: Todo[];
  /** Widget ids on the dashboard; providers are only read for visible widgets. */
  visible: Set<string>;
};
const Ctx = createContext<DashContext | null>(null);
export const DashProvider = Ctx.Provider;
const useDash = () => useContext(Ctx)!;

const ms = (s?: string) => (s ? Date.parse(s) : NaN);
const block = (c: DashContext, id: string) => (c.insights.state === "ok" ? c.insights.data.blocks.find((b) => b.id === id) : undefined);
const metricOf = (b: SourceBlock | undefined, label: string) => (b?.available ? b.metrics?.find((m) => m.label === label) : undefined);

// ---------- Provider reads (shared, cached) ----------
/** Without the list of connections nothing can be read: say so instead of loading on. */
function reachable<T>(read: { load: Load<T>; connected: boolean; known: boolean }, unreachable: boolean) {
  return unreachable ? { load: { state: "error", status: 0, message: "" } as Load<T>, connected: true, known: true } : read;
}
function useGa() {
  const c = useDash();
  const need = ["website", "sources", "pages", "overview"].some((id) => c.visible.has(id));
  const connected = c.status("google_analytics") === "connected";
  return reachable({ load: useSource<GaReport>("/api/integrations/google_analytics/report", need && connected), connected, known: c.status("google_analytics") !== "unknown" }, c.unreachable);
}
function useAds() {
  const c = useDash();
  const r = periodRange(c.period);
  const need = c.visible.has("ads") || c.visible.has("overview");
  const connected = c.status("google_ads") === "connected";
  const url = `/api/integrations/google_ads/report?from=${isoDay(r.start)}&to=${isoDay(r.end)}`;
  return reachable({ load: useSource<AdsReport>(url, need && connected), connected, known: c.status("google_ads") !== "unknown" }, c.unreachable);
}
function useSocial() {
  const c = useDash();
  const need = c.visible.has("channels") || c.visible.has("overview");
  const connected = c.status("instagram") === "connected" || c.status("facebook") === "connected";
  return reachable({ load: useSource<SocialInsights>("/api/social/insights", need && connected), connected, known: c.status("instagram") !== "unknown" }, c.unreachable);
}

// ---------- Building blocks ----------
function Change({ value, previous, higherIsBetter = true, against }: { value: number | null | undefined; previous: number | null | undefined; higherIsBetter?: boolean; against?: string }) {
  const d = delta(value, previous, higherIsBetter);
  if (!d) return null;
  return (
    <span className={"dv-change " + (d.good === true ? "is-good" : d.good === false ? "is-bad" : "")} title={against ? "t.o.v. " + against : "t.o.v. vorige periode"}>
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

export function Frame({ title, source, period, href, action, children, className = "" }: { title: string; source?: string; period?: ReactNode; href?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={"dv-card " + className} aria-label={title}>
      <header className="dv-head">
        <h3>{href ? <Link href={href}>{title}</Link> : title}</h3>
        {period && <span className="dv-period">{period}</span>}
        {source && <Tip text={source} />}
        {action}
      </header>
      <div className="dv-body">{children}</div>
    </section>
  );
}

/** Not connected / needs action / failed / no data: compact, with one button. */
function Empty({ title, text, href, cta, kind = "info" }: { title: string; text?: string; href?: string; cta?: string; kind?: "connect" | "warn" | "info" }) {
  return (
    <div className={"dv-empty is-" + kind}>
      {kind === "connect" ? <Plug size={16} aria-hidden="true" /> : kind === "warn" ? <AlertTriangle size={16} aria-hidden="true" /> : null}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {href && cta && (
        <Link href={href} className="button secondary small">
          {cta}
        </Link>
      )}
    </div>
  );
}
const Connect = ({ name, href = "/account/integraties" }: { name: string; href?: string }) => <Empty kind="connect" title={`${name} niet gekoppeld`} href={href} cta="Koppelen" />;
const Failed = ({ status }: { status: number }) =>
  status === 409 ? <Empty kind="warn" title="Keuze of koppeling nodig" href="/account/integraties" cta="Bekijken" /> : <Empty kind="warn" title="Tijdelijk niet beschikbaar" text="De gegevens konden nu niet worden opgehaald." />;
const Skeleton = ({ rows = 2 }: { rows?: number }) => (
  <div aria-busy="true" className="dv-skeleton">
    <span className="sr-only">Laden…</span>
    {Array.from({ length: rows }, (_, i) => <span key={i} className="ui-skeleton" />)}
  </div>
);
function DemoEmpty() {
  return <Empty title="Niet beschikbaar in testmodus" text="Met een echt account zie je hier gemeten gegevens." />;
}

function BlockEmpty({ b }: { b: SourceBlock | undefined }) {
  const s = unavailableState(b);
  return <Empty kind={s.cta === "Koppelen" ? "connect" : "warn"} title={s.stateTitle} text={b?.reason} href={b?.href || "/account/integraties"} cta={s.cta} />;
}

function Stat({ label, value, previous, display, higherIsBetter, tip }: { label: string; value: number | null | undefined; previous?: number | null; display?: string; higherIsBetter?: boolean; tip?: string }) {
  return (
    <div className="dv-stat">
      <span className="dv-stat-label">{label}{tip && <Tip text={tip} />}</span>
      <strong>{value == null ? "—" : display ?? fmt(value)}</strong>
      <Change value={value} previous={previous} higherIsBetter={higherIsBetter} />
    </div>
  );
}

// ---------- KPI row ----------
type Kpi = { state: "ok" | "loading" | "connect" | "unavailable" | "none"; value?: number; previous?: number | null; display?: string; higherIsBetter?: boolean; series?: number[]; note?: string; href: string };

function useKpis(): Record<KpiCard, Kpi> {
  const c = useDash();
  const range = periodRange(c.period);
  const ga = useGa();
  const ads = useAds();
  const social = useSocial();
  const loadingInsights = c.insights.state === "loading" || c.insights.state === "idle";
  const posts = c.data.posts || [];
  const publishedTimes = posts
    .filter((p) => p.status === "published" || p.instagram?.mediaId || p.facebook?.postId)
    .map((p) => ms(p.instagram?.publishedAt || p.facebook?.publishedAt || p.date));
  const published = countIn(publishedTimes, range);
  const reviews = block(c, "reviews");
  const search = block(c, "search");
  const email = block(c, "email");
  const rating = metricOf(reviews, "Gemiddelde score");
  const clicks = metricOf(search, "Klikken");
  const active = c.insights.state === "ok" && c.insights.data.dashboard?.activeCampaigns ? c.insights.data.dashboard.activeCampaigns.value : activeCampaignCounts(c.data.campaigns || [], posts, c.data.email?.campaigns || []).total;
  const opened = metricOf(email, "Geopend (indicatie)");
  const delivered = metricOf(email, "Afgeleverd");
  const contacts = c.data.contacts || [];
  const contactNew = countIn(contacts.map((x) => ms(x.createdAt)), range);
  const providerKpi = (l: { load: Load<unknown>; connected: boolean; known: boolean }, ok: () => Kpi, href: string): Kpi =>
    !l.known ? { state: "loading", href } : !l.connected ? { state: "connect", href: "/account/integraties" } : l.load.state === "ok" ? ok() : l.load.state === "error" ? { state: "unavailable", href } : { state: "loading", href };
  const socialReach = (() => {
    if (social.load.state !== "ok") return null;
    const d = social.load.data;
    const chans = [d.instagram, d.facebook].filter((x) => x.state === "connected");
    if (!chans.some((x) => x.reachAvailable)) return null;
    return chans.flatMap((x) => x.posts).filter((p) => ms(p.at) >= range.start).reduce((s, p) => s + (p.reach || 0), 0);
  })();
  const blockKpi = (b: SourceBlock | undefined, m: { value: number | null; previous: number | null } | undefined, extra: Partial<Kpi>, href: string): Kpi =>
    c.insights.state === "demo" ? { state: "unavailable", href } : loadingInsights ? { state: "loading", href } : m?.value != null ? { state: "ok", value: m.value, previous: m.previous, href, ...extra } : { state: unavailableState(b).cta === "Koppelen" ? "connect" : "unavailable", href: b?.href || href };
  return {
    visitors: providerKpi(ga, () => {
      const d = (ga.load as { data: GaReport }).data;
      return { state: "ok", value: d.users.value, previous: d.users.previous, series: d.weeks.map((w) => w.users), note: "28 dagen", href: "/inzichten" };
    }, "/inzichten"),
    reach: !social.known ? { state: "loading", href: "/social" } : !social.connected ? { state: "connect", href: "/account/integraties" } : social.load.state === "ok" ? (socialReach == null ? { state: "none", note: "Meta-toestemming nodig", href: "/social" } : { state: "ok", value: socialReach, previous: null, href: "/social" }) : social.load.state === "error" ? { state: "unavailable", href: "/social" } : { state: "loading", href: "/social" },
    rating: blockKpi(reviews, rating, { display: rating?.value != null ? fmt1(rating.value) : undefined, note: "van 5" }, "/reviews"),
    unread: c.unreadState === "loading" ? { state: "loading", href: "/inbox" } : c.unread == null ? { state: "unavailable", href: "/inbox" } : { state: "ok", value: c.unread, previous: null, higherIsBetter: false, href: "/inbox" },
    published: { state: "ok", value: published.value, previous: published.previous, series: dailyBuckets(publishedTimes, range), href: "/calendar" },
    campaigns: { state: "ok", value: active, previous: null, href: "/studio" },
    clicks: blockKpi(search, clicks, { note: "28 dagen" }, "/seo"),
    adspend: providerKpi(ads, () => {
      const d = (ads.load as { data: AdsReport }).data;
      return { state: "ok", value: d.current.cost, previous: d.previous.cost, display: euro(d.current.cost), higherIsBetter: false, series: d.weeks.map((w) => w.cost), href: "/ads" };
    }, "/ads"),
    openrate: (() => {
      if (c.insights.state === "demo") return { state: "unavailable", href: "/email" } as Kpi;
      if (loadingInsights) return { state: "loading", href: "/email" } as Kpi;
      const r = rate(opened?.value, delivered?.value);
      return r == null ? ({ state: email?.reasonCode === "no_measurements" ? "none" : "unavailable", note: email?.reasonCode === "no_measurements" ? "Nog niets verstuurd" : undefined, href: "/email" } as Kpi) : ({ state: "ok", value: r, previous: null, display: pct(r), note: "30 dagen", href: "/email" } as Kpi);
    })(),
    contacts: { state: "ok", value: contacts.length, previous: null, note: contactNew.value ? `+${fmt(contactNew.value)} nieuw` : undefined, href: "/contacten" },
  };
}

const KPI_ICON: Record<KpiCard, LucideIcon> = { visitors: Users, reach: Radio, rating: Star, unread: MessageSquare, published: Send, campaigns: Megaphone, clicks: MousePointerClick, adspend: Wallet, openrate: MailOpen, contacts: UserPlus };

function KpiIcon({ id }: { id: KpiCard }) {
  const I = KPI_ICON[id];
  return <I size={16} />;
}

export function KpiRow({ order, onDragStart, onDropOn }: { order: KpiCard[]; onDragStart?: (id: KpiCard) => void; onDropOn?: (id: KpiCard) => void }) {
  const kpis = useKpis();
  if (!order.length) return <Empty title="Geen kerncijfers gekozen" text="Kies kerncijfers via Aanpassen." />;
  return (
    <ul className="dv-kpis" aria-label="Kerncijfers">
      {order.map((id) => {
        const k = kpis[id];
        const label = KPI_CARDS.find((x) => x.id === id)!.label;
        const d = delta(k.value, k.previous, k.higherIsBetter ?? true);
        return (
          <li
            key={id}
            className={"dv-kpi is-" + k.state}
            draggable={!!onDragStart}
            onDragStart={(e) => { e.dataTransfer.setData("application/x-mafix-kpi", id); onDragStart?.(id); }}
            onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-mafix-kpi")) e.preventDefault(); }}
            onDrop={(e) => { const from = e.dataTransfer.getData("application/x-mafix-kpi"); if (from && from !== id) { e.preventDefault(); onDropOn?.(id); } }}
            data-kpi={id}
          >
            <Link href={k.href} className="dv-kpi-link">
              <span className="dv-kpi-icon" aria-hidden="true"><KpiIcon id={id} /></span>
              <span className="dv-kpi-label">{label}</span>
              {k.state === "loading" ? (
                <span className="ui-skeleton dv-kpi-skel" aria-label="Laden" />
              ) : k.state === "connect" ? (
                <span className="dv-kpi-empty"><Plug size={14} aria-hidden="true" /> Koppelen</span>
              ) : k.state === "unavailable" ? (
                <span className="dv-kpi-empty">Niet beschikbaar</span>
              ) : k.state === "none" ? (
                <span className="dv-kpi-empty">{k.note || "Nog geen gegevens"}</span>
              ) : (
                <>
                  <strong className="dv-kpi-value">{k.display ?? compact(k.value!)}</strong>
                  <span className="dv-kpi-foot">
                    {d ? <Change value={k.value} previous={k.previous} higherIsBetter={k.higherIsBetter ?? true} /> : k.note ? <span className="dv-kpi-note">{k.note}</span> : null}
                    {k.series && k.series.some((v) => v > 0) && <Sparkline values={k.series} tone={d?.good === false ? "bad" : d?.good ? "good" : "neutral"} />}
                  </span>
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Website (Google Analytics) ----------
const weekLabel = (w: string) => "wk " + w.slice(-2).replace(/^0/, "");
export function WebsiteWidget() {
  const ga = useGa();
  return (
    <Frame title="Websitebezoekers" source="Google Analytics · actieve gebruikers per week" period="28 dagen (vast)" href="/inzichten">
      {!ga.known || ga.load.state === "loading" || ga.load.state === "idle" && ga.connected ? <Skeleton rows={3} /> : !ga.connected ? <Connect name="Google Analytics" /> : ga.load.state === "error" ? <Failed status={ga.load.status} /> : (() => {
        const d = (ga.load as { data: GaReport }).data;
        return (
          <>
            <div className="dv-stats">
              <Stat label="Bezoekers" value={d.users.value} previous={d.users.previous} />
              <Stat label="Sessies" value={d.sessions.value} previous={d.sessions.previous} />
              <Stat label="Nieuwe bezoekers" value={d.newUsers.value} previous={d.newUsers.previous} />
              <Stat label="Conversies" value={d.keyEvents.value} previous={d.keyEvents.previous} tip="Belangrijke gebeurtenissen (key events) in Google Analytics" />
            </div>
            {d.weeks.length > 1 ? (
              <AreaChart name="Bezoekers en sessies per week" labels={d.weeks.map((w) => weekLabel(w.week))} series={[{ label: "Bezoekers", values: d.weeks.map((w) => w.users) }, { label: "Sessies", values: d.weeks.map((w) => w.sessions) }]} format={compact} />
            ) : <p className="dv-muted">Te weinig historie voor een grafiek.</p>}
          </>
        );
      })()}
    </Frame>
  );
}

const CHANNEL_NL: Record<string, string> = { "Organic Search": "Organisch zoeken", Direct: "Direct", "Organic Social": "Social (organisch)", Referral: "Verwijzingen", "Paid Search": "Betaald zoeken", Email: "E-mail", "Paid Social": "Social (betaald)", Unassigned: "Onbekend", Display: "Display", "Organic Video": "Video" };
export function SourcesWidget() {
  const ga = useGa();
  return (
    <Frame title="Verkeersbronnen" source="Google Analytics · sessies per kanaal" period="28 dagen (vast)" href="/inzichten">
      {!ga.known || (ga.connected && (ga.load.state === "loading" || ga.load.state === "idle")) ? <Skeleton /> : !ga.connected ? <Connect name="Google Analytics" /> : ga.load.state === "error" ? <Failed status={ga.load.status} /> : (() => {
        const d = (ga.load as { data: GaReport }).data;
        const items = d.channels.filter((x) => x.sessions > 0).slice(0, 6).map((x) => ({ label: CHANNEL_NL[x.name] || x.name, value: x.sessions }));
        return items.length ? <Donut name="Sessies per bron" items={items} format={compact} center={compact(items.reduce((s, i) => s + i.value, 0))} /> : <Empty title="Nog geen bezoek gemeten" />;
      })()}
    </Frame>
  );
}

export function PagesWidget() {
  const ga = useGa();
  return (
    <Frame title="Meest bezochte pagina's" source="Google Analytics · paginaweergaven" period="28 dagen (vast)" href="/inzichten">
      {!ga.known || (ga.connected && (ga.load.state === "loading" || ga.load.state === "idle")) ? <Skeleton rows={4} /> : !ga.connected ? <Connect name="Google Analytics" /> : ga.load.state === "error" ? <Failed status={ga.load.status} /> : (() => {
        const d = (ga.load as { data: GaReport }).data;
        return d.pages.length ? <HBars items={d.pages.slice(0, 6).map((p) => ({ label: p.path === "/" ? "Homepage" : p.path, value: p.views, hint: p.path }))} format={compact} /> : <Empty title="Nog geen weergaven gemeten" />;
      })()}
    </Frame>
  );
}

// ---------- SEO (Search Console via /api/dashboard) ----------
export function SearchWidget() {
  const c = useDash();
  const b = block(c, "search");
  const loading = c.insights.state === "loading" || c.insights.state === "idle";
  return (
    <Frame title="Zoekresultaten in Google" source="Google Search Console · Google loopt ~3 dagen achter" period="28 dagen (vast)" href="/seo">
      {c.insights.state === "demo" ? <DemoEmpty /> : loading ? <Skeleton rows={3} /> : !b?.available ? <BlockEmpty b={b} /> : (() => {
        const clicks = metricOf(b, "Klikken");
        const imps = metricOf(b, "Vertoningen");
        const series = b.series || [];
        const weighted = (rows: typeof series) => {
          const w = rows.reduce((s, r) => s + r.impressions, 0);
          return w ? rows.reduce((s, r) => s + (r.position || 0) * r.impressions, 0) / w : null;
        };
        const position = weighted(series.filter((r) => r.position));
        const ctr = rate(clicks?.value, imps?.value);
        const ctrPrev = rate(clicks?.previous, imps?.previous);
        return (
          <>
            <div className="dv-stats">
              <Stat label="Klikken" value={clicks?.value} previous={clicks?.previous} />
              <Stat label="Vertoningen" value={imps?.value} previous={imps?.previous} />
              <Stat label="CTR" value={ctr} previous={ctrPrev} display={ctr == null ? undefined : pct(ctr)} tip="Klikken gedeeld door vertoningen" />
              <Stat label="Gem. positie" value={position == null ? null : Math.round(position * 10) / 10} display={position == null ? undefined : fmt1(position)} higherIsBetter={false} tip="Gewogen naar vertoningen; lager is beter" />
            </div>
            {series.length > 1 ? (
              <AreaChart name="Klikken per dag" labels={series.map((r) => r.date.slice(8, 10) + "-" + r.date.slice(5, 7))} series={[{ label: "Klikken", values: series.map((r) => r.clicks) }]} format={compact} />
            ) : null}
          </>
        );
      })()}
    </Frame>
  );
}

// ---------- Social media ----------
export function SocialWidget() {
  const c = useDash();
  const s = useSocial();
  const range = periodRange(c.period);
  return (
    <Frame title="Social media" source="Meta · Instagram en Facebook, gemeten bij Meta" period={periodLabel(c.period)} href="/social">
      {!s.known || (s.connected && (s.load.state === "loading" || s.load.state === "idle")) ? <Skeleton rows={3} /> : !s.connected ? <Connect name="Instagram of Facebook" /> : s.load.state === "error" ? <Failed status={s.load.status} /> : (() => {
        const d = (s.load as { data: SocialInsights }).data;
        const chans = ([["Instagram", d.instagram], ["Facebook", d.facebook]] as const).filter(([, x]) => x.state === "connected");
        if (!chans.length) return <Connect name="Instagram of Facebook" />;
        const inRange = (x: (typeof chans)[number][1]) => x.posts.filter((p) => ms(p.at) >= range.start && ms(p.at) <= range.end);
        const engagement = (x: (typeof chans)[number][1]) => inRange(x).reduce((t, p) => t + p.likes + p.comments + (p.shares || 0), 0);
        const followers = chans.reduce((t, [, x]) => t + (x.account?.followers || 0), 0);
        const hasFollowers = chans.some(([, x]) => x.account?.followers != null);
        const reachOk = chans.some(([, x]) => x.reachAvailable);
        return (
          <>
            <div className="dv-stats">
              <Stat label="Volgers" value={hasFollowers ? followers : null} tip="Huidig aantal volgers; groei vergt historie die Meta niet teruggeeft" />
              <Stat label="Posts" value={chans.reduce((t, [, x]) => t + inRange(x).length, 0)} />
              <Stat label="Interacties" value={chans.reduce((t, [, x]) => t + engagement(x), 0)} tip="Likes, reacties en shares op posts uit deze periode" />
              <Stat label="Bereik" value={reachOk ? chans.reduce((t, [, x]) => t + inRange(x).reduce((u, p) => u + (p.reach || 0), 0), 0) : null} tip={reachOk ? "Bereik volgens Meta" : "Bereik vraagt een extra Meta-toestemming"} />
            </div>
            <HBars items={chans.map(([name, x]) => ({ label: name, value: engagement(x) }))} format={compact} />
          </>
        );
      })()}
    </Frame>
  );
}

// ---------- Google reviews ----------
export function ReviewsWidget() {
  const c = useDash();
  const b = block(c, "reviews");
  const loading = c.insights.state === "loading" || c.insights.state === "idle";
  return (
    <Frame title="Google-reviews" source={b?.period || "Google Bedrijfsprofiel"} period="Volgens Google" href="/reviews">
      {c.insights.state === "demo" ? <DemoEmpty /> : loading ? <Skeleton rows={2} /> : !b?.available ? <BlockEmpty b={b} /> : (() => {
        const avg = metricOf(b, "Gemiddelde score");
        const total = metricOf(b, "Reviews in totaal");
        const fresh = metricOf(b, "Nieuwe reviews");
        const open = metricOf(b, "Onbeantwoord");
        return (
          <div className="dv-stats is-2">
            <Stat label="Gemiddelde score" value={avg?.value} display={avg?.value == null ? undefined : fmt1(avg.value) + " ★"} />
            <Stat label="Reviews totaal" value={total?.value} />
            <Stat label="Nieuw (30 dagen)" value={fresh?.value} previous={fresh?.previous} />
            <Stat label="Onbeantwoord" value={open?.value} tip="Van de laatste 50 reviews" />
          </div>
        );
      })()}
    </Frame>
  );
}

// ---------- Google Ads ----------
export function AdsWidget() {
  const mobile = useMobile();
  const c = useDash();
  const ads = useAds();
  return (
    <Frame title="Google Ads" source="Google Ads · kosten in de valuta van het account" period={periodLabel(c.period)} href="/ads">
      {!ads.known || (ads.connected && (ads.load.state === "loading" || ads.load.state === "idle")) ? <Skeleton rows={3} /> : !ads.connected ? <Connect name="Google Ads" /> : ads.load.state === "error" ? <Failed status={ads.load.status} /> : (() => {
        const d = (ads.load as { data: AdsReport }).data;
        const cur = d.current, prev = d.previous;
        const money = (n: number, digits = 0) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: d.account.currency || "EUR", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
        const ctr = rate(cur.clicks, cur.impressions);
        const cpc = cur.clicks ? cur.cost / cur.clicks : null;
        const cpa = cur.conversions ? cur.cost / cur.conversions : null;
        return (
          <>
            <div className="dv-stats is-6">
              <Stat label="Kosten" value={cur.cost} previous={prev.cost} display={money(cur.cost)} higherIsBetter={false} />
              <Stat label="Klikken" value={cur.clicks} previous={prev.clicks} />
              <Stat label="Conversies" value={cur.conversions} previous={prev.conversions} display={fmt1(cur.conversions)} />
              <Stat label="CTR" value={ctr} previous={rate(prev.clicks, prev.impressions)} display={ctr == null ? undefined : pct(ctr)} />
              <Stat label="CPC" value={cpc} previous={prev.clicks ? prev.cost / prev.clicks : null} display={cpc == null ? undefined : money(cpc, 2)} higherIsBetter={false} />
              <Stat label="Kosten/conversie" value={cpa} previous={prev.conversions ? prev.cost / prev.conversions : null} display={cpa == null ? undefined : money(cpa, 2)} higherIsBetter={false} />
            </div>
            {d.weeks.length > 1 && <AreaChart name="Kosten per periode" labels={d.weeks.map((w) => (d.unit === "date" || (!mobile && w.week.length === 10) ? w.week.slice(8, 10) + "-" + w.week.slice(5, 7) : w.week.slice(5)))} series={[{ label: "Kosten", values: d.weeks.map((w) => w.cost) }]} format={(n) => money(n)} height={150} />}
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
export function EmailWidget() {
  const c = useDash();
  const b = block(c, "email");
  const loading = c.insights.state === "loading" || c.insights.state === "idle";
  const stats = useSource<EmailStats>("/api/email/stats", c.visible.has("email") && !!b?.available);
  const campaigns = c.data.email?.campaigns || [];
  const scheduled = campaigns.filter((x) => x.status === "scheduled").length;
  const subscribed = (c.data.contacts || []).filter((x) => x.newsletter?.status === "subscribed" || x.status === "Ingeschreven").length;
  return (
    <Frame title="E-mailmarketing" source="E-mailprovider (afleveringen, opens, klikken) en Mafix" period="30 dagen (vast)" href="/email">
      {c.insights.state === "demo" ? <DemoEmpty /> : loading ? <Skeleton rows={2} /> : (
        <>
          <div className="dv-stats">
            {b?.available ? (() => {
              const sent = metricOf(b, "Verstuurd"), delivered = metricOf(b, "Afgeleverd"), opened = metricOf(b, "Geopend (indicatie)"), clicked = metricOf(b, "Geklikt");
              const or = rate(opened?.value, delivered?.value), cr = rate(clicked?.value, delivered?.value);
              return (
                <>
                  <Stat label="Verstuurd" value={sent?.value} />
                  <Stat label="Open rate" value={or} display={or == null ? undefined : pct(or)} tip="Indicatie: sommige e-mailprogramma's melden opens niet of automatisch" />
                  <Stat label="Click rate" value={cr} display={cr == null ? undefined : pct(cr)} />
                </>
              );
            })() : null}
            <Stat label="Ingeschreven" value={subscribed} />
            <Stat label="Ingepland" value={scheduled} />
          </div>
          {!b?.available && b?.reasonCode !== "no_measurements" && <BlockEmpty b={b} />}
          {b?.reasonCode === "no_measurements" && <p className="dv-muted">Nog geen campagne verstuurd in de afgelopen 30 dagen.</p>}
          {stats.state === "ok" && stats.data.items.length > 0 && (
            <table className="dv-table">
              <thead><tr><th>Campagne</th><th>Verstuurd</th><th>Open</th><th>Klik</th></tr></thead>
              <tbody>
                {[...stats.data.items].sort((a, b2) => b2.sentAt.localeCompare(a.sentAt)).slice(0, 5).map((x, i) => {
                  const name = campaigns.find((k) => k.id === x.campaignId);
                  return (
                    <tr key={x.campaignId + i}>
                      <td title={name?.title || name?.subject}>{name?.title || name?.subject || "Campagne"}</td>
                      <td>{fmt(x.sent)}</td>
                      <td>{rate(x.opened, x.sent) == null ? "—" : pct(rate(x.opened, x.sent)!)}</td>
                      <td>{rate(x.clicked, x.sent) == null ? "—" : pct(rate(x.clicked, x.sent)!)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </Frame>
  );
}

// ---------- Content Studio (Mafix's own records) ----------
export function ContentWidget() {
  const c = useDash();
  const range = periodRange(c.period);
  const posts = c.data.posts || [];
  const mails = c.data.email?.campaigns || [];
  const all = [...posts.map((p) => ({ s: p.status as string, created: ms(p.createdAt), ch: "Social" })), ...mails.map((m) => ({ s: m.status as string, created: ms(m.createdAt), ch: "E-mail" }))];
  const created = countIn(all.map((x) => x.created), range);
  const by = (s: string) => all.filter((x) => x.s === s).length;
  const publishedTimes = [
    ...posts.filter((p) => p.status === "published").map((p) => ms(p.instagram?.publishedAt || p.facebook?.publishedAt || p.date)),
    ...mails.filter((m) => m.status === "sent").map((m) => ms(m.delivery?.sentAt || m.date)),
  ];
  const buckets = dailyBuckets(publishedTimes, range);
  const days = buckets.length;
  const labels = buckets.map((_, i) => new Date(range.end - (days - 1 - i) * 86_400_000).toLocaleDateString("nl-NL", { day: "numeric", month: "short" }));
  return (
    <Frame title="Content" source="Mafix · Content Studio en e-mail" period={periodLabel(c.period)} href="/studio">
      <div className="dv-stats">
        <Stat label="Gemaakt" value={created.value} previous={created.previous} />
        <Stat label="Wacht op akkoord" value={by("draft")} tip="Concepten die nog goedgekeurd moeten worden" />
        <Stat label="Goedgekeurd" value={by("approved")} tip="Goedgekeurd, nog niet ingepland" />
        <Stat label="Ingepland" value={by("scheduled")} />
        <Stat label="Gepubliceerd" value={countIn(publishedTimes, range).value} />
      </div>
      <Bars name="Gepubliceerd per dag" values={buckets} labels={labels} />
      {created.value > 0 && <HBars items={["Social", "E-mail"].map((ch) => ({ label: ch, value: all.filter((x) => x.ch === ch && x.created >= range.start).length }))} />}
    </Frame>
  );
}

// ---------- Planning ----------
export function PlanningWidget({ items }: { items: { id: string; title: string; at: string; source: string; href: string }[] }) {
  return (
    <Frame title="Aankomende planning" source="Mafix-contentkalender" period={<><span className="mb-keep">Komende </span>7 dagen</>} href="/calendar">
      {items.length ? (
        <ul className="dv-list">
          {items.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link href={i.href}>
                <time>{new Date(i.at).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}</time>
                <span>{i.title}</span>
                <em>{i.source}</em>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty title="Niets ingepland" href="/studio/maken" cta="Content maken" />}
    </Frame>
  );
}

// ---------- Inbox, contacts ----------
export function InboxWidget() {
  const c = useDash();
  return (
    <Frame title="Inbox" source="Gesprekken met ongelezen berichten" href="/inbox">
      {c.unreadState === "loading" ? <Skeleton /> : c.unreadState === "error" ? <Failed status={0} /> : c.unread == null ? <DemoEmpty /> : (
        <div className="dv-big">
          <strong>{fmt(c.unread)}</strong>
          <span>{c.unread === 1 ? "ongelezen gesprek" : "ongelezen gesprekken"}</span>
          <Link href="/inbox" className="text-link">Naar Inbox <ArrowRight size={13} aria-hidden="true" /></Link>
        </div>
      )}
    </Frame>
  );
}
export function ContactsWidget() {
  const c = useDash();
  const contacts = c.data.contacts || [];
  const n = countIn(contacts.map((x) => ms(x.createdAt)), periodRange(c.period));
  return (
    <Frame title="Contacten" source="Mafix-contacten" period={periodLabel(c.period)} href="/contacten">
      <div className="dv-stats is-2">
        <Stat label="Totaal" value={contacts.length} />
        <Stat label="Nieuw" value={n.value} previous={n.previous} />
      </div>
    </Frame>
  );
}

// ---------- Attention required (replaces the large to-do list) ----------
export function AttentionWidget() {
  const c = useDash();
  const open = c.todos.filter((t) => !t.done);
  const urgent = open.filter((t) => t.urgent);
  const list = [...urgent, ...open.filter((t) => !t.urgent)].slice(0, 5);
  // Only on a phone: messages and reviews that wait for an answer. On a
  // computer their own widgets show this next to the list.
  const reviews = metricOf(block(c, "reviews"), "Onbeantwoord")?.value ?? 0;
  const waiting = [
    { id: "unread", n: c.unread ?? 0, one: "ongelezen gesprek", many: "ongelezen gesprekken", href: "/inbox" },
    { id: "reviews", n: reviews, one: "review zonder antwoord", many: "reviews zonder antwoord", href: "/reviews?tab=inbox" },
  ].filter((w) => w.n > 0);
  return (
    <Frame title="Aandacht nodig" period={urgent.length ? `${urgent.length} urgent` : undefined} className={urgent.length ? "is-alert" : ""}>
      {list.length || waiting.length ? (
        <ul className="dv-attn">
          {waiting.map((w) => (
            <li key={w.id} className="mb-only">
              <Link href={w.href}>
                <span className="dv-dot" aria-hidden="true" />
                <span>{fmt(w.n)} {w.n === 1 ? w.one : w.many}</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </li>
          ))}
          {list.map((t) => (
            <li key={t.id} className={t.urgent ? "is-urgent" : ""}>
              <Link href={t.href}>
                {t.urgent ? <AlertTriangle size={14} aria-hidden="true" /> : <span className="dv-dot" aria-hidden="true" />}
                {t.wide ? (
                  <>
                    <span className="mb-only">{t.title}</span>
                    <span className="mb-hide" title={t.wide + ". " + t.detail}>
                      {t.wide}
                    </span>
                  </>
                ) : (
                  <span title={t.detail}>{t.title}</span>
                )}
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {!list.length && <p className={"dv-muted" + (waiting.length ? " mb-hide" : "")}>Alles is bijgewerkt.</p>}
    </Frame>
  );
}

export function AgentWidget() {
  const { ask, busy } = useAgent();
  return (
    <Frame title="Vraag Mafix" href="/agent" className="dv-agent">
      <AgentComposer size="compact" busy={busy} attachments={false} onSubmit={(text) => ask(text)} placeholder="Vraag Mafix iets…" />
    </Frame>
  );
}
