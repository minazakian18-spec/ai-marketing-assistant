import type { BrowserContext } from "@playwright/test";
import { buildRecommendations } from "../../src/lib/seo/recommendations.ts";
import { computeScores, runChecks } from "../../src/lib/seo/checks.ts";
import { WORKFLOWS, workflowStatus } from "../../src/lib/automation.ts";
import { DEFAULT_MEDIA_SETTINGS } from "../../src/lib/media-pricing.ts";
import { dag, plaatje, werkruimte } from "./gegevens.ts";

// Een "echt account" zonder echte server: de pagina komt binnen via de
// testmodus (die verstoppen we voor de browsercode) en elk /api-verzoek
// krijgt hier een nagemaakt antwoord. Er gaat niets naar buiten; wat de app
// probeerde te versturen staat in `verzonden`.
export type Verzoek = { methode: string; pad: string; inhoud: string };
export type Aanpassing = (pad: string, methode: string) => { status?: number; inhoud: unknown; wacht?: number } | undefined;

const uid = (i: number) => "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
const LANG = "Wat een geweldige avond! We zaten met de hele familie aan de grote tafel bij het raam en iedereen heeft genoten van de verse truffelpasta. De bediening dacht goed mee met de allergie van onze dochter. Alleen het parkeren in de buurt was lastig, dus kom op tijd of neem de bus. Wij komen zeker terug voor het kerstmenu en nemen dan ook opa en oma mee.";
const reviews = Array.from({ length: 34 }, (_, i) => ({
  id: "review-" + i, provider: "google", location: "locations/1", reviewer: { name: ["Lotte Verhoeven", "Mohammed-Amine van den Oosterkamp", "Sanne B.", "J. Pietersen"][i % 4], photoUrl: null, anonymous: false },
  rating: [5, 4, 2, 5, 1, 3][i % 6], comment: i % 7 === 3 ? "" : i % 3 ? "Lekker gegeten en snel geholpen. Volgende keer graag iets minder zout." : LANG,
  createTime: dag(-i * 2 - 1), updateTime: dag(-i * 2 - 1), reply: i % 3 === 1 ? { comment: "Bedankt voor je bezoek! We zien je graag snel weer.", updateTime: dag(-i * 2) } : null,
  draft: i === 0 || i === 3 ? { comment: "Wat fijn om te lezen, Lotte! Leuk dat jullie met de hele familie hebben genoten. Tot snel bij Da Giovanni.", createdAt: dag(0, 8) } : null,
}));
const totalen = (n: number) => ({ cost: 41.5 * n, clicks: 52 * n, impressions: 1830 * n, conversions: 3 * n, value: 120 * n });
const weken = (n: number, stap: number) => Array.from({ length: n }, (_, i) => dag(-(n - i) * stap, 12).slice(0, 10));
const post = (i: number, platform: string) => ({ id: platform + i, platform, at: dag(-i * 3 - 2, 9 + (i % 10)), format: ["photo", "carousel", "reel"][i % 3], caption: ["Verse truffelpasta, alleen deze week", "Wie neem jij mee naar het kerstdiner?", "Achter de schermen bij chef Marco"][i % 3], permalink: "https://voorbeeld.test/p/" + i, thumb: plaatje, likes: 40 + ((i * 37) % 210), comments: 2 + ((i * 7) % 24), shares: i % 5, reach: 900 + i * 130 });
const kanaal = (p: string) => ({ state: "connected", account: { name: p === "instagram" ? "@ristorantedagiovanni_utrecht" : "Ristorante Da Giovanni & Zonen", followers: 2841, posts: 412 }, posts: Array.from({ length: 14 }, (_, i) => post(i, p)), reachAvailable: true });

const pagina = (pad: string, over = {}) => ({ url: "https://www.voorbeeld.test" + pad, status: 200, redirects: [], contentType: "text/html", bytes: 54000, loadMs: 420, title: "Ristorante Da Giovanni", metaDescription: "", canonical: null, robotsMeta: "", xRobotsTag: "", noindex: false, nofollow: false, lang: "nl", viewport: "width=device-width", h1: ["Welkom"], headings: [1, 2, 2], headingSkips: 0, images: 6, imagesMissingAlt: 3, missingAltSamples: ["pizza.jpg"], internalLinkCount: 12, externalLinkCount: 2, emptyLinks: 1, structuredData: [], mixedContent: 0, wordCount: 180, textSample: "Welkom bij Da Giovanni", ogTitle: "", ogDescription: "", ...over });
const seoSite = { startUrl: "https://www.voorbeeld.test/", finalUrl: "https://www.voorbeeld.test/", reachable: true, startStatus: 200, https: true, httpRedirectsToHttps: true, hsts: false, nosniff: false, robots: { found: true, status: 200, blocksStart: false, sitemaps: [], crawlDelayMs: 0 }, sitemap: { found: false, url: null, urls: 0 }, crawl: { limit: 50, crawled: 6, skippedByRobots: 0, stopped: "done" as const }, links: { checked: 40, broken: [{ url: "https://www.voorbeeld.test/oude-menukaart-zomer-2024-met-een-heel-lange-naam", status: 404, foundOn: ["https://www.voorbeeld.test/menu"], internal: true }], unverified: 0 }, keyword: "italiaans restaurant utrecht" };
const paginas = ["/", "/menu", "/reserveren", "/over-ons-en-onze-familiegeschiedenis-sinds-1994", "/contact", "/vacatures"].map((p, i) => pagina(p, i === 1 ? { title: "", wordCount: 40 } : {}));
const psiEen = (strategy: "mobile" | "desktop") => ({ ok: true as const, strategy, finalUrl: seoSite.startUrl, lighthouseVersion: "12", categories: { performance: 61, accessibility: 88, bestPractices: 92, seo: 90 }, lab: { fcp: { value: 1900, display: "1,9 s", score: 0.8 }, lcp: { value: 4200, display: "4,2 s", score: 0.4 }, tbt: { value: 210, display: "210 ms", score: 0.8 }, cls: { value: 0.02, display: "0,02", score: 1 }, si: { value: 3900, display: "3,9 s", score: 0.7 } }, field: null, opportunities: [{ id: "images", title: "Afbeeldingen kleiner maken", display: "Bespaart 1,2 s" }], audits: { viewport: 1, fontSize: 1 } });
const psi = { mobile: psiEen("mobile"), desktop: psiEen("desktop") };
const checks = runChecks({ site: seoSite, pages: paginas, psi } as never);
const scores = computeScores(checks);
const rapport = { version: 1, site: seoSite, pages: paginas, psi, checks, scores, recommendations: buildRecommendations(checks, psi as never) };
const scan = (i: number) => ({ id: uid(900 + i), status: "completed", trigger: "manual", scores: { overall: (scores.overall || 60) - i * 4, categories: scores.categories }, created_at: dag(-i * 14 - 1), completed_at: dag(-i * 14 - 1), error: null });

const bestanden = Array.from({ length: 22 }, (_, i) => ({ id: uid(300 + i), name: ["truffelpasta.jpg", "Foto van de grote tafel bij het raam met kerstversiering.jpg", "logo-dagiovanni.png", "menukaart-winter-2026.pdf"][i % 4], kind: ["image", "image", "logo", "document"][i % 4], mimeType: ["image/jpeg", "image/jpeg", "image/png", "application/pdf"][i % 4], size: 240000 + i * 91000, albumId: i % 5 ? null : uid(290), createdAt: dag(-i), url: plaatje }));
const gesprek = (i: number, o = {}) => ({ id: uid(i), channel: ["instagram", "messenger", "gmail"][i % 3], accountId: "a", contact: { name: ["Sanne de Vries", "Mohammed-Amine van den Oosterkamp", "Peter Smit"][i % 3], handle: "@klant" + i }, contactId: null, subject: "", status: "open", assignedUserId: null, lastMessageAt: dag(0, 9 - i * 5), lastInboundAt: dag(0, 9 - i * 5), preview: ["Kan er ook een kinderstoel bij?", "Hoi, hebben jullie zaterdag nog een tafel voor acht personen, het liefst bij het raam?", "Top, dank je!"][i % 3], lastDirection: i % 4 === 3 ? "outbound" : "inbound", unread: i < 2 ? i + 1 : 0, labels: [], ...o });
const gesprekken = Array.from({ length: 18 }, (_, i) => gesprek(i));
const chats = Array.from({ length: 14 }, (_, i) => ({ id: uid(500 + i), title: ["Ideeën voor het kerstmenu en de nieuwsbrief van december", "Reviews van november", "Instagram-post zondag"][i % 3], folder_id: i === 2 ? uid(480) : null, pinned: i === 0, archived: false, message_count: 6, last_message_at: dag(-i, 9) }));
const chatberichten = Array.from({ length: 8 }, (_, i) => ({ id: uid(600 + i), role: i % 2 ? "assistant" : "user", content: i % 2 ? "Dit zijn drie ideeën:\n\n1. **Kerstbrunch** voor families\n2. Een kijkje achter de schermen\n3. De wijn van de maand\n\n| Dag | Bericht | Kanaal |\n|---|---|---|\n| Maandag | Kerstbrunch | Instagram |\n| Woensdag | Wijn van de maand | Facebook |\n\nMeer lezen: https://voorbeeld.test/een-heel-lange-link-die-niet-vanzelf-afbreekt-op-een-telefoon" : "Geef me ideeën voor een post over ons kerstmenu.", created_at: dag(0, 7 + i / 10), status: "complete", error: null, actions: null }));
const verbinding = (provider: string, status = "connected") => ({ provider, status, display_name: provider === "gmail" ? "info@voorbeeld.test" : "Ristorante Da Giovanni", scopes: [], last_synced_at: dag(0, 8), expires_at: null, metadata: { messaging: true } });
const google = { status: "connected", connected: true, accountEmail: "info@voorbeeld.test", email: "info@voorbeeld.test", mine: true, lastSyncedAt: dag(0, 8), location: { name: "Ristorante Da Giovanni", address: "Voorbeeldstraat 1, 3511 AA Utrecht" }, services: [["google_business", "Bedrijfsprofiel"], ["google_calendar", "Agenda"], ["google_search_console", "Search Console"], ["gmail", "E-mail versturen"]].map(([provider, label], i) => ({ provider, label, purpose: "Voor " + label.toLowerCase(), href: "/reviews", status: i === 2 ? "reconnect_required" : "connected", granted: i !== 2 })) };
const blokken = [
  { id: "search", source: "Google Search Console", title: "Zoekresultaten in Google", available: true, period: "Laatste 28 dagen", href: "/seo", metrics: [{ label: "Vertoningen", value: 18420, previous: 15210 }, { label: "Klikken", value: 812, previous: 860 }, { label: "Gemiddelde positie", value: 8.4, previous: 9.1 }] },
  { id: "reviews", source: "Google Bedrijfsprofiel", title: "Google-reviews", available: true, href: "/reviews", metrics: [{ label: "Gemiddelde score", value: 4.4, previous: null }, { label: "Reviews in totaal", value: 318, previous: null }, { label: "Onbeantwoord", value: 6, previous: null }] },
  { id: "email", source: "Mafix e-mail", title: "E-mailcampagnes", available: true, href: "/email", metrics: [{ label: "Verstuurd", value: 640, previous: null }, { label: "Geopend (indicatie)", value: 301, previous: null }, { label: "Geklikt", value: 44, previous: null }] },
  { id: "instagram", source: "Instagram", title: "Instagram", available: true, href: "/social", metrics: [{ label: "Volgers", value: 2841, previous: 2790 }, { label: "Bereik", value: 12400, previous: 9800 }] },
  { id: "activity", source: "Mafix", title: "Activiteit in Mafix", available: true, href: "/studio", metrics: [{ label: "Gepubliceerd", value: 6, previous: 4 }] },
];
// Het dashboard vraagt zijn cijfers met een periode (?from=&to=).
const dashboardBlokken = (q: URLSearchParams) => {
  const eind = dag(-3).slice(0, 10), van = q.get("from"), tot = q.get("to") || "";
  const start = van && van !== "all" ? van : dag(van ? -200 : -30).slice(0, 10), stop = !tot || tot > eind ? eind : tot;
  const dagen = Math.round((Date.parse(stop) - Date.parse(start)) / 86400000) + 1;
  const reeks = Array.from({ length: Math.max(0, dagen) }, (_, i) => ({ date: new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10), clicks: 18 + ((i * 13) % 21), impressions: 520 + ((i * 97) % 260), position: 8 + (i % 5) / 5 }));
  const som = (k: "clicks" | "impressions") => reeks.reduce((t, r) => t + r[k], 0);
  const vorige = van === "all" ? null : 1;
  return blokken.map((b) => b.id === "search" ? { ...b, range: { start, end: stop }, series: reeks, metrics: [{ label: "Klikken", value: som("clicks"), previous: vorige && Math.round(som("clicks") * 0.9) }, { label: "Vertoningen", value: som("impressions"), previous: vorige && Math.round(som("impressions") * 1.05) }] }
    : b.id === "reviews" ? { ...b, metrics: [...b.metrics, { label: "Nieuwe reviews", value: 11, previous: vorige && 8 }] }
    : b.id === "email" ? { ...b, metrics: [{ label: "Verstuurd", value: 640, previous: vorige && 590 }, { label: "Afgeleverd", value: 631, previous: vorige && 580 }, { label: "Geopend (indicatie)", value: 301, previous: vorige && 262 }, { label: "Geklikt", value: 44, previous: vorige && 47 }] } : b);
};
const klant = (i: number) => ({ id: uid(700 + i), name: ["Bistro De Gouden Lepel en Catering Service Amersfoort", "Bloemenwinkel Roos", "Kapsalon Knip"][i % 3], state: ["active", "pending", "expired"][i % 3], lastDay: i % 3 === 2 ? "2026-12-01" : null, pendingMembers: i === 0 ? 1 : 0, aiLimit: null, priceCents: 9900, plan: "growth", unpaidInvoices: i % 2, createdAt: dag(-60 - i), ownerEmail: "eigenaar.met.een.lang.adres" + i + "@voorbeeld.test", tokensThisMonth: 120400, costUsdThisMonth: 1.2, billing: "active", integrations: { connected: ["instagram"], attention: i % 2 ? ["gmail"] : [] } });
const aanvraag = (i: number) => ({ id: uid(800 + i), status: ["demo_requested", "application_pending"][i % 2], payment_status: "not_started", demo_completed_at: null, demo_scheduled_at: i ? null : dag(1, 15), demo_note: null, name: "Test Ondernemer " + i, email: "ondernemer" + i + "@voorbeeld.test", company: "Restaurant Voorbeeld " + i, phone: "06 12345678", website: "https://voorbeeld.test", industry: "Restaurant", plan: "growth", message: "Graag een demo op een rustige middag.", preferred_time: null, rejection_reason: null, created_at: dag(-2), account: null, events: [] });

export function antwoord(pad: string, q: URLSearchParams, methode: string, inhoud: string): { status?: number; inhoud: unknown } {
  const ja = (d: unknown) => ({ inhoud: d });
  const m = (re: RegExp) => re.exec(pad);
  if (pad === "/api/workspace") return methode === "PUT" ? ja({ version: 2 }) : ja({ data: werkruimte, draftScope: "test", version: 1, role: "OWNER" });
  if (pad === "/api/integrations") return ja({ scope: "test", connections: ["instagram", "facebook", "google", "google_business", "google_calendar", "google_search_console", "gmail", "google_analytics", "google_ads"].map((p) => verbinding(p)) });
  if (pad === "/api/integrations/health") return ja({ items: [], checks: [], services: [] });
  if (pad === "/api/integrations/facebook/status") return ja({ configured: true, approved: true, status: "connected", page: { id: "1", name: "Ristorante Da Giovanni" } });
  if (pad === "/api/integrations/google/status") return ja(google);
  if (/^\/api\/integrations\/google_[a-z_]+\/status$/.test(pad)) return ja({ ...google, customerId: "123-456-7890", propertyId: "1", propertyName: "dagiovanni.voorbeeld.test" });
  if (pad === "/api/integrations/google_ads/report") return ja({ account: { id: "1", name: "Da Giovanni", currency: "EUR" }, period: { from: q.get("from"), to: q.get("to"), days: 30 }, unit: "week", current: totalen(10), previous: totalen(8), weeks: weken(8, 7).map((week, i) => ({ week, ...totalen(1 + (i % 4)) })), campaigns: ["Zoeken: reserveren italiaans restaurant Utrecht centrum", "Kerstmenu", "Bezorging doordeweeks"].map((name, i) => ({ id: "c" + i, name, status: i === 2 ? "PAUSED" : "ENABLED", type: i ? "PERFORMANCE_MAX" : "SEARCH", dailyBudget: 12.5, ...totalen(5 - i) })), searchTerms: ["italiaans restaurant utrecht", "restaurant met kinderstoel in de buurt van utrecht centraal", "pizza"].map((term, i) => ({ term, ...totalen(3 - i) })) });
  if (pad === "/api/integrations/google_analytics/report") return ja({ users: { value: 3120, previous: 2800 }, sessions: { value: 4210, previous: 4400 }, newUsers: { value: 2500, previous: 2300 }, keyEvents: { value: 86, previous: 71 }, weeks: weken(4, 7).map((_, i) => ({ week: String(202648 + i), users: 700 + i * 60, sessions: 900 + i * 80 })), channels: [["Organic Search", 2100], ["Direct", 900], ["Organic Social", 640], ["Referral", 210]].map(([name, sessions]) => ({ name, sessions })), pages: ["/", "/menu", "/over-ons-en-onze-familiegeschiedenis-sinds-1994", "/reserveren"].map((path, i) => ({ path, views: 1800 - i * 400 })) });
  if (pad === "/api/insights" || pad === "/api/dashboard") return ja({ blocks: pad === "/api/dashboard" ? dashboardBlokken(q) : blokken, generatedAt: dag(0, 9), dashboard: { activeCampaigns: { value: 3, previous: 2, asOf: dag(0, 9), source: "Mafix" }, publishedPosts: { value: 6, previous: 4 } } });
  if (pad === "/api/dashboard/preferences") return methode === "GET" ? ja({ layout: null, preferences: null }) : ja({ ok: true });
  if (pad === "/api/reviews/all") return ja({ reviews, nextPageToken: null, averageRating: 4.4, totalReviewCount: 34, complete: true, fetchedAt: dag(0, 9), source: "cache" });
  if (/^\/api\/reviews/.test(pad)) return methode === "GET" ? ja({ settings: null, reviews }) : ja({ suggestion: "Bedankt voor je review! We geven je tip over het zout door aan de keuken.", text: "Bedankt voor je review! We geven je tip over het zout door aan de keuken.", reply: { comment: "Bedankt voor je review!", updateTime: dag(0, 10) }, ok: true });
  if (pad === "/api/social/insights") return ja({ instagram: kanaal("instagram"), facebook: kanaal("facebook"), fetchedAt: dag(0, 9) });
  if (pad === "/api/social/publish") return methode === "GET" ? ja({ capability: { ready: true, code: "ready", message: "Je kunt berichten op Instagram plaatsen.", account: "ristorantedagiovanni_utrecht" }, facebook: { ready: true, code: "ready", message: "Je kunt berichten op Facebook plaatsen.", account: "Ristorante Da Giovanni" } }) : ja({ ok: true, results: {}, channels: {} });
  if (pad === "/api/email/send") return methode === "GET" ? ja({ capability: { ready: true, testReady: true, code: "ready", message: "Klaar om te versturen." }, recipients: 128 }) : ja({ ok: true, status: "queued" });
  if (pad === "/api/email/stats") return ja({ items: [{ campaignId: "mail-3", sentAt: dag(-7), status: "completed", recipients: 640, sent: 631, opened: 301, clicked: 44 }] });
  if (pad === "/api/library") return ja({ albums: [{ id: uid(290), name: "Kerst 2026", description: "Foto's voor december", system: false, count: 5, createdAt: dag(-20) }], files: bestanden, usage: { used: 48_000_000, quota: 1_000_000_000 }, canEdit: true });
  if (m(/^\/api\/library\/(files|media)\/.+/)) return ja({ url: plaatje });
  if (pad === "/api/inbox/unread") return ja({ unread: 3 });
  if (pad === "/api/inbox") {
    const ch = q.get("channel"), f = q.get("filter");
    const lijst = gesprekken.filter((c) => (!ch || c.channel === ch) && (f !== "reply" || c.lastDirection === "inbound") && (f !== "unread" || c.unread) && (f !== "resolved" || c.status === "resolved"));
    const kanaal = gesprekken.filter((c) => !ch || c.channel === ch);
    return ja({ conversations: lijst, nextCursor: null, channels: ["gmail", "instagram", "messenger"].map((channel) => ({ channel, state: "connected", account: "Ristorante Da Giovanni" })), unread: 3, unreadByChannel: { gmail: 0, instagram: 1, messenger: 2 }, needsReply: kanaal.filter((c) => c.lastDirection === "inbound").length, total: kanaal.length, userId: "u" });
  }
  const conv = m(/^\/api\/inbox\/([0-9a-f-]{36})(\/\w+)?$/);
  if (conv) {
    if (methode !== "GET") return conv[2] === "/ai" ? ja({ text: "Natuurlijk! We zetten een kinderstoel voor je klaar." }) : ja({ ok: true, status: "sent" });
    const c = gesprekken.find((x) => x.id === conv[1]) || gesprekken[0];
    return ja({ conversation: c, messages: Array.from({ length: 12 }, (_, i) => ({ id: "m" + i, direction: i % 3 === 1 ? "outbound" : "inbound", author: i % 3 === 1 ? "Jij" : c.contact.name, body: i % 4 === 2 ? "Hoi! We willen zaterdag met acht personen komen eten, het liefst rond zeven uur bij het raam. Kan dat nog? Er is ook een kindje van twee bij." : c.preview, attachments: [], status: i % 3 === 1 ? "sent" : "received", error: null, createdAt: dag(-1, 12 + i) })), hasMore: false, window: { applies: true, open: true, closesAt: dag(1, 9) }, capabilities: { label: "Instagram", window: 24, templates: false, outboundAttachments: false, subject: false, delivery: "provider", live: "webhook" }, contact: null, members: [{ userId: "u", name: "Jij" }] });
  }
  if (pad === "/api/agent") return methode === "GET" ? ja({ configured: true }) : ja({ configured: true, conversation: chats[0], userMessage: { id: uid(690), role: "user", content: JSON.parse(inhoud || "{}").text || "", created_at: dag(0, 10), status: "complete", error: null, actions: null }, reply: { id: uid(691), role: "assistant", content: "Dit is een nagemaakt antwoord van Mafix, speciaal voor de test.", created_at: dag(0, 10), status: "complete", error: null, actions: null } });
  if (pad === "/api/agent/conversations") return ja({ conversations: chats, folders: [{ id: uid(480), name: "Kerst 2026", instructions: null }], more: false });
  if (m(/^\/api\/agent\/conversations\/.+/)) return ja({ messages: chatberichten, more: false, conversation: chats[0] });
  if (pad === "/api/calendar") return ja({ status: "disconnected", connected: false, settings: { mirror: false, mirrorCalendarId: "" }, calendars: [] });
  if (pad === "/api/seo/sites") return ja({ sites: [{ id: uid(1), url: seoSite.startUrl, host: "www.voorbeeld.test", focusKeyword: seoSite.keyword, verified: true, verifiedAt: dag(-30), verificationToken: "test", schedule: "weekly", nextScanAt: dag(5), gscProperty: "sc-domain:voorbeeld.test", pageLimit: 50, latest: { ...scan(0), stage: null, progress: {} } }], searchConsole: "connected", limits: { sites: 3, scansPerDay: 5 }, pagespeedKey: true, role: "OWNER" });
  if (m(/^\/api\/seo\/sites\/[^/]+\/scans$/)) return ja({ scans: [0, 1, 2, 3].map(scan) });
  if (m(/^\/api\/seo\/sites\/[^/]+\/tasks$/)) return ja({ tasks: {}, verified: {} });
  if (m(/^\/api\/seo\/sites\/[^/]+\/search-console$/)) {
    const r = (i: number) => ({ clicks: 60 - i * 9, impressions: 1400 - i * 120, ctr: 1.8 + i, position: 6 + i });
    return ja({ status: "ok", property: "sc-domain:voorbeeld.test", properties: [{ siteUrl: "sc-domain:voorbeeld.test" }], range: { start: "2026-11-16", end: "2026-12-13" }, totals: { clicks: 812, impressions: 18420, ctr: 4.4, position: 8.4 }, daily: weken(28, 1).map((date, i) => ({ date, clicks: 20 + (i % 9), impressions: 600 + i * 4, ctr: 4, position: 8 })), queries: ["italiaans restaurant utrecht", "restaurant met kinderstoel in de buurt van utrecht centraal", "da giovanni", "pizza bezorgen", "kerstdiner utrecht"].map((key, i) => ({ key, ...r(i) })), pages: paginas.slice(0, 5).map((p, i) => ({ key: p.url, ...r(i) })) });
  }
  if (m(/^\/api\/seo\/scans\/[^/]+$/)) return ja({ scan: { ...scan(0), stage: null, progress: {}, report: rapport } });
  if (pad === "/api/contacts/sources") return ja({ sources: [{ id: uid(50), kind: "google_sheet", name: "Reserveringen 2026", frequency: "daily", active: true, publicKey: null, sheetId: "x", mapping: null, newsletterFormId: null, nextSyncAt: dag(1), lastSyncAt: dag(0, 6), lastStatus: "ok", lastError: null, lastResult: { added: 3, updated: 12, skipped: 1 }, createdAt: dag(-40) }], intake: "https://voorbeeld.test/api/contacts/intake" });
  if (pad === "/api/newsletter/forms") return ja({ forms: [{ id: uid(60), public_key: "pk_test", name: "Nieuwsbrief website", consent_text: "Ja, ik wil de nieuwsbrief ontvangen.", privacy_policy_url: null, privacy_policy_version: "1", allowed_origins: [], redirect_url: null, double_opt_in: true, active: true }], emailConfigured: true, endpoint: "https://voorbeeld.test/api/newsletter/subscribe", hostedBase: "https://voorbeeld.test/nieuwsbrief/" });
  if (pad === "/api/plan") return ja({ state: "active", planId: "growth", name: "Growth", entitlements: ["social_publishing", "email_campaigns", "review_auto_reply", "seo", "ads", "research", "inbox", "calendar", "carousel", "carousels", "images"], inspirationMax: 3, carouselSlides: 10, imageLimit: 100 });
  if (pad === "/api/billing") return ja({ state: "active", subscription: { plan: "growth", billing_interval: "month", current_period_end: dag(14) }, invoices: Array.from({ length: 5 }, (_, i) => ({ number: "MFX-2026-00" + (i + 1), date: Math.floor(Date.parse(dag(-30 * i)) / 1000), amount: 9900, currency: "eur", status: i ? "paid" : "open", url: "https://voorbeeld.test/factuur", pdf: "https://voorbeeld.test/factuur.pdf" })), invoiceError: false, checkout: true, portal: true, yearly: true });
  if (pad === "/api/ai-usage") return ja({ configured: true, plan: { id: "growth", name: "Growth", state: "paid" }, credits: { total: 1500, used: 1310, remaining: 190 }, period: { start: dag(-15), end: dag(15) }, actions: ["Social post", "E-mailcampagne", "Reviewantwoord", "Afbeelding", "SEO-analyse"].map((label, i) => ({ action: "a" + i, label, credits: 1 + i, used: 12 * i, limit: i % 2 ? 60 : null, included: i !== 4 })), requests: 240, failed: 3 });
  if (pad === "/api/workspaces") return ja({ workspaces: [{ workspace_id: uid(1), role: "OWNER", workspaces: { name: "Ristorante Da Giovanni & Zonen Utrecht" } }, { workspace_id: uid(2), role: "ADMIN", workspaces: { name: "Pizzeria De Tweede Vestiging" } }], activeWorkspace: uid(1), active: uid(1) });
  if (pad === "/api/team") return ja({ members: [], invites: [], ok: true });
  if (pad === "/api/notifications") return ja({ preferences: [], notifications: [{ id: "n1", title: "Publicatie mislukt", body: "Je Instagram-post 'Kinderen eten gratis' is niet geplaatst.", read_at: null }, { id: "n2", title: "Nieuwe review", body: "Lotte gaf 5 sterren.", read_at: dag(-1) }], channels: { IN_APP: "available", EMAIL: "available" } });
  if (pad === "/api/privacy") return ja({ requests: [] });
  if (pad === "/api/automation") return ja({ role: "OWNER", workflows: WORKFLOWS.map((w) => workflowStatus(w, { preference: true, permitted: false, requirements: [{ label: "Google Bedrijfsprofiel gekoppeld", met: true }, { label: "Automatische taken staan aan", met: false }], pendingApprovals: 2, lastRun: null, recentFailures: 0 })) });
  if (pad === "/api/research") return ja({ reports: [], items: [], research: [] });
  if (pad === "/api/admin/me") return ja({ admin: true });
  if (m(/^\/api\/admin\/workspaces\/.+/)) return ja({ id: uid(700), name: klant(0).name, state: "active", lastDay: null, ownAccount: false, createdAt: dag(-60), aiLimit: null, priceCents: 9900, note: "Belt liever dan mailt.", subscription: { plan: "growth", state: "active", interval: "month", periodEnd: dag(14), viaStripe: false }, usage: { tokens: 120400, costUsd: 1.2, requests: 88 }, members: [{ userId: "u", access: "approved", confirmed: true, email: "eigenaar.met.een.lang.adres0@voorbeeld.test", role: "OWNER", lastSignIn: dag(-1) }], integrations: [{ provider: "instagram", status: "connected", name: "@goudenlepel", updatedAt: dag(-3) }], invoices: [{ id: uid(5), period: "2026-12-01", amountCents: 9900, status: "open", paidAt: null, note: null }], events: [{ event: "approved", at: dag(-50) }] });
  if (pad === "/api/admin/workspaces") return ja({ workspaces: Array.from({ length: 7 }, (_, i) => klant(i)), webhookDiagnostics: [] });
  if (pad === "/api/admin/applications") return ja({ applications: [0, 1, 2].map(aanvraag) });
  if (pad === "/api/admin/media") return ja({ ready: true, settings: { ...DEFAULT_MEDIA_SETTINGS, ready: true }, keys: { higgsfield: false, elevenlabs: false, webhook: false, ffmpeg: true }, totals: { revenueEur: 297, mediaUsd: 0, textUsd: 3.1, costEur: 2.9, contributionEur: 294.1, credits: 0, jobs: 0, failed: 0, budgetUsedPct: 0, usdPerCreditActual: null }, providers: [], models: [], days: [], open: { count: 0, credits: 0, maxUsd: 0, oldest: null }, failed: [], customers: [] });
  // Nagemaakte AI-antwoorden: er wordt geen betaalde AI aangeroepen.
  if (pad === "/api/generate/instagram") {
    const vraag = JSON.parse(inhoud || "{}") as { prompt?: string; type?: string };
    return ja({ ...werkruimte.posts[0], id: "post-nieuw", title: vraag.prompt || "Nieuw", topic: vraag.prompt || "Nieuw", type: vraag.type || "Post", status: "draft", date: "", caption: "Vers uit de keuken: onze truffelpasta is terug. Alleen deze week, zolang de truffels er zijn.\n\nReserveer je tafel via de link in onze bio.", hashtags: "#truffel #pasta #utrecht #restaurant", media: [] });
  }
  if (pad === "/api/generate/post-variants") return ja({ variants: ["Onze truffelpasta is terug. Alleen deze week, zolang de truffels er zijn.", "Verse truffel, verse pasta en een goed glas wijn. Wie neem jij mee?", "Van de markt naar je bord: proef deze week onze truffelpasta."].map((caption) => ({ caption, hashtags: "#truffel #pasta #utrecht" })) });
  if (pad === "/api/library/files" && methode === "POST") return ja({ ids: [uid(300)] });
  if (pad === "/api/contacts/analyze") return ja({ analysis: { segments: [], tags: [{ tag: "Kerstmenu-gasten", reason: "Reserveerde vorig jaar in december.", members: [0, 1, 2, 3] }], summary: "Een derde van je contacten kwam dit kwartaal terug." } });
  if (pad === "/api/integrations/google_ads/ideas" && methode !== "GET") return ja({ focus: (JSON.parse(inhoud || "{}") as { focus?: string }).focus || "nieuw", summary: "Je kerstmenu verdient een eigen campagne.", based_on: { ads_data: true, brand_hub: true, period: "laatste 30 dagen" }, missing_data: ["Omzet per reservering"], ideas: [{ title: "Zoekcampagne voor het kerstmenu in Utrecht", kind: "nieuwe campagne", what: "Een aparte campagne met zoekwoorden rond kerstdiner en kerstmenu.", why: "Nu delen deze zoekopdrachten hun budget met lunch.", data_basis: "42 klikken op kerstzoekwoorden in 30 dagen", impact: "Meer reserveringen in december", risks: "Klikken zijn duurder in december.", how_to_apply: ["Open Google Ads", "Kies Nieuwe campagne"], confidence: "middel", confidence_reason: "De cijfers gaan over 30 dagen.", knowledge: [], campaign: { type: "Zoeken", goal: "Reserveringen", ad_groups: ["Kerstdiner", "Kerstmenu"], audience: "Gezinnen in de buurt", locations: "Utrecht en 10 km eromheen", bidding: "Maximale conversies", daily_budget: 12, landing_page: "/kerstmenu", tracking: "Reservering geplaatst" }, keywords: ["kerstdiner utrecht", "kerstmenu italiaans restaurant"], negative_keywords: ["recept"], headlines: ["Kerstmenu in Utrecht", "Reserveer je kersttafel"], descriptions: ["Vijf gangen met verse truffel. Reserveer op tijd."] }] });
  if (pad === "/api/generate/image") return ja({ image: plaatje });
  if (pad === "/api/generate/edit") return ja({ results: ["Onze truffelpasta is terug. Kom deze week proeven.", "Verse truffel, verse pasta. Alleen deze week.", "Tijd voor truffel: reserveer nu je tafel."].slice(0, inhoud.includes("alternatives") ? 3 : 1) });
  if (pad === "/api/generate/copy") return ja({ text: "Bij Da Giovanni koken wij al dertig jaar met verse producten uit de streek." });
  if (pad === "/api/generate/email") return ja({ ...werkruimte.email.campaigns[0], id: "mail-nieuw", status: "draft" });
  if (pad === "/api/generate/ideas") return ja({ ideas: [0, 1, 2, 3, 4, 5].map((i) => ({ title: ["Kerstbrunch voor de hele familie", "Achter de schermen bij de pastamaker", "Wijn van de maand"][i % 3], note: "Laat zien wat er op tafel komt en vertel hoe gasten reserveren.", occasion: i ? "" : "Kerst", channel: ["instagram", "email", "story"][i % 3] })) });
  if (pad === "/api/generate/campaign") {
    const wil = (JSON.parse(inhoud || "{}") as { channels?: string[] }).channels || [];
    const heeft = (k: string) => wil.includes(k);
    return ja({ draft: { title: "Truffelweken", instagram: heeft("instagram") ? { caption: "De truffelweken zijn begonnen. Reserveer je tafel.", hashtags: "#truffel #pasta", visual_brief: "Close-up van de pasta" } : null, facebook: heeft("facebook") ? { caption: "De truffelweken zijn begonnen. Kom langs met het hele gezin." } : null, story: heeft("story") ? { text: "Truffelweken", visual_brief: "Staande foto van het bord" } : null, email: heeft("email") ? { subject: "De truffelweken zijn begonnen", preview: "Proef het zelf", body: "Beste gast,\n\nDe truffel is er weer.\n\nGroet,\nDa Giovanni", cta: "Reserveer nu" } : null, copy: heeft("copy") ? { title: "Truffelweken", body: "Proef deze maand onze verse truffelpasta." } : null, ctas: ["Reserveer nu", "Bekijk het menu"], schedule: wil.map((channel, i) => ({ channel, day_offset: i * 2 + 1, time: "17:00" })), missing_facts: ["Tot welke datum lopen de truffelweken?"] } });
  }
  if (pad === "/api/generate/carousel") return ja({ plan: { title: "Zo maken wij truffelpasta", concept: "Van deeg tot bord in vijf stappen", audience: "Gasten uit de buurt", goal: "Reserveringen", visual_style: "Warm en donker", slides: ["Van deeg tot bord", "Het deeg rust een nacht", "Wij snijden met de hand", "Truffel van de markt", "Reserveer je tafel"].map((headline) => ({ headline, body: "Elke dag vers gemaakt in onze eigen keuken.", image_brief: headline })), caption: "Zo maken wij onze truffelpasta.", hashtags: "#pasta #truffel" } });
  if (methode !== "GET") return ja({ ok: true });
  return ja({});
}

export async function echtAccount(context: BrowserContext, base: string, aanpassing?: Aanpassing): Promise<Verzoek[]> {
  const verzonden: Verzoek[] = [];
  await context.addCookies([{ name: "mafix-local-demo", value: "1", url: base }]);
  await context.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
    Object.defineProperty(document, "cookie", { configurable: true, get: () => d.get!.call(document).split("; ").filter((x: string) => !x.startsWith("mafix-local-demo")).join("; "), set: (v) => d.set!.call(document, v) });
  });
  await context.route("**/api/**", async (r) => {
    const u = new URL(r.request().url()), methode = r.request().method(), inhoud = r.request().postData() || "";
    if (methode !== "GET") verzonden.push({ methode, pad: u.pathname, inhoud });
    // Een foto uit de bibliotheek: een echt plaatje, geen JSON.
    if (methode === "GET" && r.request().resourceType() === "image") return void (await r.fulfill({ contentType: "image/png", body: Buffer.from(plaatje.split(",")[1], "base64") }).catch(() => {}));
    const eigen = aanpassing?.(u.pathname, methode);
    if (eigen?.wacht) await new Promise((ok) => setTimeout(ok, eigen.wacht));
    const a = eigen || antwoord(u.pathname, u.searchParams, methode, inhoud);
    // Net als de echte server: de koppelingen horen bij de gevraagde werkruimte.
    const scope = r.request().headers()["x-mafix-scope"];
    if (u.pathname === "/api/integrations" && scope && (a.inhoud as { scope?: string }).scope) (a.inhoud as { scope: string }).scope = scope;
    await r.fulfill({ status: a.status || 200, contentType: "application/json", body: JSON.stringify(a.inhoud) }).catch(() => {});
  });
  return verzonden;
}
