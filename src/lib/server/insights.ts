import "server-only";
import { adminClient } from "./supabase";
import { readWorkspace } from "./workspace-store";
import { listGoogleReviews } from "./google-business";
import { searchDaily } from "./search-console";
import { HttpError } from "./access";
import { integrationIssue } from "../integration-status";
import { activeCampaignCounts, periodCompare, type Metric, type SourceBlock } from "../insights";
import type { Post } from "../types";
import type { EmailCampaign } from "../email-model";
import type { Campaign } from "../campaigns";
import { monthToDate } from "../dashboard-overview";

// Marketing results for Insights, only from measured sources:
//   - Mafix itself: content made, approved, really published/sent;
//   - Google Search Console (when a property is linked in SEO Intelligence);
//   - Google Business Profile reviews (when connected);
//   - e-mail campaigns sent through Mafix (provider delivery events);
//   - Instagram publications done through Mafix (reach/engagement need an
//     extra Meta permission, so they are reported as not available).
// Every block says where its numbers come from; a source that cannot deliver
// says why instead of showing zeros.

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

const errorIssue = (e: unknown) =>
  e instanceof HttpError && e.status === 429 ? "quota" as const :
  e instanceof HttpError && e.status === 403 ? "permission_missing" as const :
  e instanceof HttpError && e.status === 409 ? "access_lost" as const : "temporary" as const;

export async function insights(workspaceId: string, now = Date.now()) {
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
    period: "30 dagen vs. de 30 dagen ervoor",
    href: "/studio",
    metrics: [
      periodCompare("Instagram-posts gemaakt", posts.map((p) => created(p.createdAt)), now),
      periodCompare("E-mails gemaakt", mails.map((c) => created(c.createdAt)), now),
      periodCompare("Echt gepubliceerd op Instagram", posts.filter((p) => p.instagram?.mediaId).map((p) => created(p.instagram!.publishedAt)), now),
      periodCompare("Echt verstuurde campagnes", mails.filter((c) => c.delivery).map((c) => created(c.delivery!.sentAt)), now),
    ],
  });

  // Search Console via the property linked in SEO Intelligence.
  const search = async (blocks: SourceBlock[]) => {
    const property = (sites?.[0]?.gsc_property as string) || "";
    if (!connected("google_search_console")) blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: issue("google_search_console") ?? "unavailable", reason: reason("google_search_console", "Koppel Google Search Console om klikken en vertoningen te zien."), href: "/account/integraties" });
    else if (!property) blocks.push({ id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: false, reasonCode: sitesError ? "temporary" : "selection_required", reason: sitesError ? "Websitegegevens konden niet worden geladen." : "Kies in SEO Intelligence welke Search Console-property bij je website hoort.", href: "/seo" });
    else
      try {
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
            periodCompare("Nieuwe reviews", times, now),
            { label: "Onbeantwoord", value: page.reviews.filter((r) => !r.reply).length, previous: null },
          ],
        });
      } catch (e) {
        blocks.push({ id: "reviews", source: "Google Bedrijfsprofiel", title: "Google-reviews", available: false, reasonCode: errorIssue(e), reason: "Google gaf nu geen reviews terug. Bekijk de status bij Integraties.", href: "/account/integraties" });
      }
  };

  // E-mail delivery (provider events of real sends).
  const email = async (blocks: SourceBlock[]) => {
    const since = new Date(now - 30 * DAY).toISOString();
    const { data: runs, count, error: runsError } = await db().from("email_campaign_runs").select("id,sent,created_at", { count: "exact" }).eq("workspace_id", workspaceId).eq("kind", "send").gte("created_at", since);
    const emailUnavailable = (isError: boolean) => blocks.push({ id: "email", source: "E-mail via Mafix", title: "E-mailresultaten", available: false, reasonCode: isError ? "temporary" : "no_measurements", reason: isError ? "E-mailresultaten konden niet volledig worden geladen." : "Nog geen campagne verstuurd via Mafix in de afgelopen 30 dagen.", href: "/email" });
    if (runsError || (count ?? 0) > (runs?.length ?? 0)) emailUnavailable(true);
    else if (!runs?.some((run) => run.sent > 0)) emailUnavailable(false);
    else {
      const { data: rows, count: deliveries, error } = await db().from("email_deliveries").select("status,opened_at,clicked_at,updated_at", { count: "exact" }).eq("workspace_id", workspaceId).in("run_id", runs.map((r) => r.id)).limit(20000);
      const d = rows || [];
      const sent = runs.reduce((s, r) => s + (r.sent || 0), 0);
      if (error || (deliveries ?? 0) > d.length) emailUnavailable(true);
      else blocks.push({
        id: "email",
        source: "E-mail via Mafix",
        title: "E-mailresultaten",
        available: true,
        syncedAt: d.reduce<string | undefined>((latest, item) => item.updated_at && (!latest || item.updated_at > latest) ? item.updated_at : latest, undefined),
        period: "Laatste 30 dagen, volgens de e-mailprovider",
        href: "/email",
        metrics: [
          { label: "Verstuurd", value: sent, previous: null },
          { label: "Afgeleverd", value: d.filter((x) => x.status === "delivered").length, previous: null },
          { label: "Geopend (indicatie)", value: d.filter((x) => x.opened_at).length, previous: null },
          { label: "Geklikt", value: d.filter((x) => x.clicked_at).length, previous: null },
          { label: "Bounces en klachten", value: d.filter((x) => x.status === "bounced" || x.status === "complained").length, previous: null },
        ],
      });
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
