import "server-only";
import { adminClient } from "./supabase";
import { readWorkspace } from "./workspace-store";
import { listGoogleReviews } from "./google-business";
import { searchDaily, searchDays, SEARCH_LAG_DAYS, SEARCH_MONTHS } from "./search-console";
import { HttpError } from "./access";
import { integrationIssue } from "../integration-status";
import { activeCampaignCounts, periodCompare, type Metric, type SourceBlock } from "../insights";
import type { Post } from "../types";
import type { EmailCampaign } from "../email-model";
import type { Campaign } from "../campaigns";
import { monthToDate } from "../dashboard-overview";
import { buckets, daysBetween, inPrevious, inRange, shiftDay, type Range } from "../dashboard-metrics";

// Marketing results for Insights, only from measured sources:
//   - Mafix itself: content made, approved, really published/sent;
//   - Google Search Console (when a property is linked in SEO Intelligence);
//   - Google Business Profile reviews (when connected);
//   - e-mail campaigns sent through Mafix (provider delivery events);
//   - Instagram publications done through Mafix (reach/engagement need an
//     extra Meta permission, so they are reported as not available).
// Every block says where its numbers come from; a source that cannot deliver
// says why instead of showing zeros.

const LAST_REVIEWS = "van de laatste 50 reviews";
const db = () => adminClient();
const DAY = 86400_000;
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function searchWindows(perf: Awaited<ReturnType<typeof searchDaily>>) {
  const start = Date.parse(perf.range.start);
  const boundary = date(start + 28 * DAY);
  const previousEnd = date(start + 27 * DAY);
  const previous = perf.daily.filter((row) => row.date >= perf.range.start && row.date <= previousEnd);
  const current = perf.daily.filter((row) => row.date >= boundary && row.date <= perf.range.end);
  const sum = (rows: typeof current, key: "clicks" | "impressions") => rows.reduce((total, row) => total + row[key], 0);
  const metric = (label: string, key: "clicks" | "impressions"): Metric => ({
    label, value: sum(current, key), previous: sum(previous, key),
  });
  return {
    range: { start: boundary, end: perf.range.end, previousStart: perf.range.start, previousEnd },
    metrics: [metric("Klikken", "clicks"), metric("Vertoningen", "impressions")],
    // Daily values of the current window, for the dashboard chart (same measured rows).
    series: current.map((row) => ({ date: row.date, clicks: row.clicks, impressions: row.impressions, position: row.position })),
  };
}

/**
 * Search Console for a chosen period. Google runs a few days behind and keeps
 * about sixteen months, so the numbers can cover fewer days than asked:
 * `range` says which ones. The comparison takes the same days of the period
 * before, and is left out when Google no longer has all of them.
 */
export async function searchPeriod(workspaceId: string, property: string, now: number, period: Range) {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const newest = day(now - SEARCH_LAG_DAYS * DAY);
  const kept = new Date(now);
  kept.setUTCMonth(kept.getUTCMonth() - SEARCH_MONTHS);
  const oldest = day(kept.getTime());
  const from = period.from && period.from > oldest ? period.from : oldest;
  const to = period.to < newest ? period.to : newest;
  if (from > to) return null;
  const shift = period.from ? daysBetween(period.from, period.to) : 0;
  const before = period.previousStart === null ? null : period.compare === "month" ? monthBefore(from, to) : { start: shiftDay(from, -shift), end: shiftDay(to, -shift) };
  const compare = before && from === period.from && before.start >= oldest ? before : null;
  const rows = await searchDays(workspaceId, property, compare?.start ?? from, to);
  const current = rows.filter((r) => r.date >= from && r.date <= to);
  const previous = compare && rows.filter((r) => r.date >= compare.start && r.date <= compare.end);
  const metric = (label: string, key: "clicks" | "impressions"): Metric => ({
    label, value: current.reduce((n, r) => n + r[key], 0), previous: previous ? previous.reduce((n, r) => n + r[key], 0) : null,
  });
  // "Alle tijd" starts on the first day Google has numbers for.
  const first = period.from ? from : (current.map((r) => r.date).sort()[0] ?? from);
  return {
    range: { start: first, end: to, ...(compare ? { previousStart: compare.start, previousEnd: compare.end } : {}) },
    metrics: [metric("Klikken", "clicks"), metric("Vertoningen", "impressions")],
    series: current.map((r) => ({ date: r.date, clicks: r.clicks, impressions: r.impressions, position: r.position })),
  };
}
const monthBefore = (from: string, to: string) => {
  const start = shiftDay(from, -1).slice(0, 8) + "01";
  const end = shiftDay(start, daysBetween(from, to) - 1);
  return { start, end: end < from ? end : shiftDay(from, -1) };
};

const errorIssue = (e: unknown) =>
  e instanceof HttpError && e.status === 429 ? "quota" as const :
  e instanceof HttpError && e.status === 403 ? "permission_missing" as const :
  e instanceof HttpError && e.status === 409 ? "access_lost" as const : "temporary" as const;

const RUNS = 1000;
/** Totals of the campaigns sent in a stretch of time, or null when there were none. */
async function emailCounts(workspaceId: string, start: number, end?: number) {
  const from = new Date(start).toISOString();
  const until = end === undefined ? null : new Date(end).toISOString();
  let sent = 0;
  for (let page = 0; ; page++) {
    let query = db().from("email_campaign_runs").select("id,sent").eq("workspace_id", workspaceId).eq("kind", "send").gte("created_at", from);
    if (until) query = query.lte("created_at", until);
    const { data, error } = await query.order("id").range(page * RUNS, (page + 1) * RUNS - 1);
    if (error) throw error;
    sent += (data || []).reduce((n, run) => n + (run.sent || 0), 0);
    if ((data?.length ?? 0) < RUNS) break;
  }
  if (!sent) return null;
  // The campaign's own send date decides, so a late open still belongs to it.
  const deliveries = (columns: string, options?: { count: "exact"; head: true }) => {
    const query = db().from("email_deliveries").select(columns + ",email_campaign_runs!inner(id)", options).eq("workspace_id", workspaceId).eq("email_campaign_runs.kind", "send").gte("email_campaign_runs.created_at", from);
    return until ? query.lte("email_campaign_runs.created_at", until) : query;
  };
  const count = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await query;
    if (error || n === null) throw error ?? new Error("no count");
    return n;
  };
  const only = { count: "exact", head: true } as const;
  const [delivered, opened, clicked, bounced, latest] = await Promise.all([
    count(deliveries("id", only).eq("status", "delivered")),
    count(deliveries("id", only).not("opened_at", "is", null)),
    count(deliveries("id", only).not("clicked_at", "is", null)),
    count(deliveries("id", only).in("status", ["bounced", "complained"])),
    deliveries("updated_at").order("updated_at", { ascending: false }).limit(1),
  ]);
  if (latest.error) throw latest.error;
  return { sent, delivered, opened, clicked, bounced, syncedAt: (latest.data as unknown as { updated_at?: string }[] | null)?.[0]?.updated_at };
}

/** `period`: only for the dashboard. Without it every source keeps its own window (28 or 30 days). */
export async function insights(workspaceId: string, now = Date.now(), period?: Range) {
  const counted = (label: string, times: number[]): Metric =>
    period
      ? { label, value: times.filter((t) => inRange(t, period)).length, previous: period.previousStart === null ? null : times.filter((t) => inPrevious(t, period)).length }
      : periodCompare(label, times, now);
  const [ws, { data: conns, error: connectionsError }, { data: sites, error: sitesError }] = await Promise.all([
    readWorkspace(workspaceId),
    db().from("integration_connections").select("provider,status").eq("workspace_id", workspaceId),
    db().from("seo_sites").select("host,gsc_property").eq("workspace_id", workspaceId).not("gsc_property", "is", null).order("host").limit(1),
  ]);
  const issue = (p: string) => connectionsError ? "temporary" as const : integrationIssue(conns?.find((c) => c.provider === p)?.status);
  const reason = (p: string, missing: string) => issue(p) === "not_connected" ? missing : "Bekijk de actuele status van deze koppeling bij Integraties.";
  const connected = (p: string) => (conns || []).some((c) => c.provider === p && c.status === "connected");
  const posts = (ws.posts || []) as Post[];
  const mails = ((ws.email as { campaigns?: EmailCampaign[] })?.campaigns || []) as EmailCampaign[];
  const activeCampaigns = activeCampaignCounts((ws.campaigns || []) as Campaign[], posts, mails).total;
  const publishedPosts = monthToDate(posts
    .filter((p) => p.status === "published" || p.instagram?.mediaId || p.facebook?.postId)
    .map((p) => Date.parse(p.instagram?.publishedAt || p.facebook?.publishedAt || p.date || ""))
    .filter(Number.isFinite), new Date(now));
  const blocks: SourceBlock[] = [];

  // Mafix activity (always measured: it is the workspace's own data).
  const created = (d?: string) => (d ? Date.parse(d) : NaN);
  blocks.push({
    id: "activity",
    source: "Mafix",
    title: "Je marketingactiviteit",
    available: true,
    syncedAt: new Date().toISOString(),
    ...(period ? {} : { period: "30 dagen vs. de 30 dagen ervoor" }),
    href: "/studio",
    metrics: [
      counted("Instagram-posts gemaakt", posts.map((p) => created(p.createdAt))),
      counted("E-mails gemaakt", mails.map((c) => created(c.createdAt))),
      counted("Echt gepubliceerd op Instagram", posts.filter((p) => p.instagram?.mediaId).map((p) => created(p.instagram!.publishedAt))),
      counted("Echt verstuurde campagnes", mails.filter((c) => c.delivery).map((c) => created(c.delivery!.sentAt))),
    ],
  });

  // Search Console via the property linked in SEO Intelligence.
  const search = async (blocks: SourceBlock[]) => {
    const property = (sites?.[0]?.gsc_property as string) || "";
    if (!connected("google_search_console")) blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: issue("google_search_console") ?? "unavailable", reason: reason("google_search_console", "Koppel Google Search Console om klikken en vertoningen te zien."), href: "/account/integraties" });
    else if (!property) blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: sitesError ? "temporary" : "selection_required", reason: sitesError ? "Websitegegevens konden niet worden geladen." : "Kies in SEO Intelligence welke Search Console-property bij je website hoort.", href: "/seo" });
    else
      try {
        if (period) {
          const found = await searchPeriod(workspaceId, property, now, period);
          if (found) blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: true, href: "/seo", syncedAt: new Date().toISOString(), ...found });
          else blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: "no_measurements", reason: "Google heeft over deze dagen geen zoekcijfers (meer). De cijfers lopen enkele dagen achter en gaan ongeveer 16 maanden terug.", href: "/seo" });
          return;
        }
        const perf = await searchDaily(workspaceId, property, now);
        blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: true, period: "28 dagen vs. de 28 dagen ervoor (Google loopt ~3 dagen achter)", href: "/seo", syncedAt: new Date().toISOString(), ...searchWindows(perf) });
      } catch (e) {
        blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: errorIssue(e), reason: "Search Console gaf nu geen gegevens terug. Probeer het later opnieuw of controleer de koppeling.", href: "/account/integraties" });
      }
  };

  // Google reviews.
  const reviews = async (blocks: SourceBlock[]) => {
    if (!connected("google_business")) blocks.push({ id: "reviews", source: "Google Bedrijfsprofiel", title: "Google-reviews", available: false, reasonCode: issue("google_business") ?? "unavailable", reason: reason("google_business", "Koppel Google Bedrijfsprofiel om je reviews en score te volgen."), href: "/account/integraties" });
    else
      try {
        const page = await listGoogleReviews(workspaceId, { pageSize: 50 });
        const times = page.reviews.map((r) => Date.parse(r.createTime));
        // Newest change first: reviews that were not read are all older than the
        // last one that was. So the count is complete from that moment on.
        const readAll = !page.nextPageToken;
        const since = readAll ? 0 : Math.min(...page.reviews.map((r) => Date.parse(r.updateTime || r.createTime)));
        const fresh = counted("Nieuwe reviews", times);
        if (period && since > period.start) fresh.note = LAST_REVIEWS;
        if (period?.previousStart != null && since > period.previousStart) fresh.previous = null;
        blocks.push({
          id: "reviews",
          source: "Google Bedrijfsprofiel",
          title: "Google-reviews",
          available: true,
          syncedAt: new Date().toISOString(),
          period: "Score en totaal volgens Google; aantallen over de laatste 50 reviews",
          href: "/reviews",
          metrics: [
            { label: "Gemiddelde score", value: (page.totalReviewCount ?? 0) > 0 ? page.averageRating : null, previous: null },
            { label: "Reviews in totaal", value: page.totalReviewCount, previous: null },
            fresh,
            { label: "Onbeantwoord", value: page.reviews.filter((r) => !r.reply).length, previous: null, ...(period && !readAll ? { note: LAST_REVIEWS } : {}) },
          ],
        });
      } catch (e) {
        blocks.push({ id: "reviews", source: "Google Bedrijfsprofiel", title: "Google-reviews", available: false, reasonCode: errorIssue(e), reason: "Google gaf nu geen reviews terug. Bekijk de status bij Integraties.", href: "/account/integraties" });
      }
  };

  // E-mail delivery (provider events of real sends), counted by the database:
  // a long period can hold any number of deliveries.
  const email = async (blocks: SourceBlock[]) => {
    const unavailable = (isError: boolean) => blocks.push({ id: "email", source: "E-mail via Mafix", title: "E-mailresultaten", available: false, reasonCode: isError ? "temporary" : "no_measurements", reason: isError ? "E-mailresultaten konden niet volledig worden geladen." : period ? "Geen campagne verstuurd via Mafix in deze periode." : "Nog geen campagne verstuurd via Mafix in de afgelopen 30 dagen.", href: "/email" });
    const since = period ? period.start : now - 30 * DAY;
    try {
      const [current, before] = await Promise.all([
        emailCounts(workspaceId, since, period?.end),
        period?.previousStart != null && period.previousEnd != null ? emailCounts(workspaceId, period.previousStart, period.previousEnd) : null,
      ]);
      if (!current) return void unavailable(false);
      const metric = (label: string, key: "sent" | "delivered" | "opened" | "clicked" | "bounced"): Metric => ({ label, value: current[key], previous: before ? before[key] : null });
      blocks.push({
        id: "email",
        source: "E-mail via Mafix",
        title: "E-mailresultaten",
        available: true,
        syncedAt: current.syncedAt,
        ...(period ? {} : { period: "Laatste 30 dagen, volgens de e-mailprovider" }),
        href: "/email",
        metrics: [metric("Verstuurd", "sent"), metric("Afgeleverd", "delivered"), metric("Geopend (indicatie)", "opened"), metric("Geklikt", "clicked"), metric("Bounces en klachten", "bounced")],
      });
    } catch {
      unavailable(true);
    }
  };

  // Three separate sources: ask them at the same time, show them in this order.
  for (const found of await Promise.all([search, reviews, email].map(async (source) => {
    const own: SourceBlock[] = [];
    await source(own);
    return own;
  }))) blocks.push(...found);

  // Instagram: Mafix knows its own publications; reach needs instagram_manage_insights.
  blocks.push({
    id: "instagram",
    source: "Instagram",
    title: "Instagram-bereik en interacties",
    available: false,
    reasonCode: connected("instagram") ? "approval_required" : issue("instagram") ?? "unavailable",
    reason: connected("instagram") ? "Bereik, likes en reacties leest Mafix nog niet uit: daarvoor is een extra Meta-toestemming (instagram_manage_insights) nodig." : "Koppel Instagram. Bereik en interacties volgen zodra Meta de extra toestemming heeft goedgekeurd.",
    href: connected("instagram") ? "/social" : "/account/integraties",
  });
  return { generatedAt: new Date(now).toISOString(), blocks, dashboard: { activeCampaigns: { value: activeCampaigns, previous: null, asOf: new Date(now).toISOString(), source: "Mafix" }, publishedPosts: { ...publishedPosts, asOf: new Date(now).toISOString(), source: "Mafix" } } };
}
