import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import * as m from "../src/lib/dashboard-metrics.ts";
import * as d from "../src/lib/dashboard-layout.ts";
import { socialTotals } from "../src/lib/dashboard-social.ts";
import { memoryDb, serverLoader } from "./helpers/server-loader.mjs";

const NOW = new Date("2026-12-19T12:00:00").getTime();

// ---------- Periodes ----------
test("periode: één dag, een periode in het verleden en alle tijd", () => {
  const one = m.periodRange("2026-12-03..2026-12-03", NOW);
  assert.equal(one.days, 1);
  assert.equal(m.isoDay(one.start), "2026-12-03");
  assert.equal(m.isoDay(one.end), "2026-12-03");
  assert.equal(m.isoDay(one.previousStart), "2026-12-02");
  assert.equal(m.isoDay(one.previousEnd), "2026-12-02");

  const past = m.periodRange("2026-11-03..2026-11-18", NOW);
  const at = (day) => new Date(day + "T12:00:00").getTime();
  // De einddatum telt: wat na de periode komt, hoort er niet bij.
  assert.deepEqual(m.countIn([at("2026-11-02"), at("2026-11-03"), at("2026-11-18"), at("2026-11-19"), at("2026-12-10")], past), { value: 2, previous: 1 });
  assert.equal(m.isoDay(past.previousStart), "2026-10-18", "evenveel dagen ervoor");
  assert.equal(m.isoDay(past.previousEnd), "2026-11-02");

  const all = m.periodRange("all", NOW);
  assert.equal(all.from, null);
  assert.equal(all.previousStart, null);
  assert.deepEqual(m.countIn([at("2019-01-01"), at("2026-12-10"), NOW + 1], all), { value: 2, previous: null });
  assert.equal(m.periodQuery("all", NOW), "from=all&to=2026-12-19");
});

test("periode: ongeldige datums worden geweigerd, een oude keuze blijft geldig", () => {
  const today = "2026-12-19";
  assert.equal(m.periodProblem("2026-12-03", "2026-12-18", today), "");
  assert.equal(m.periodProblem(today, today, today), "");
  assert.match(m.periodProblem("2026-02-31", today, today), /geldige datum/);
  assert.match(m.periodProblem("", today, today), /geldige datum/);
  assert.match(m.periodProblem(today, "2026-12-20", today), /toekomst/);
  assert.match(m.periodProblem("2026-12-18", "2026-12-03", today), /vóór/);
  for (const old of ["today", "7d", "30d", "month", "90d"]) assert.equal(m.readPeriod(old, NOW), old);
  assert.equal(m.readPeriod("2026-12-03..2026-12-18", NOW), "2026-12-03..2026-12-18");
  for (const bad of ["1y", "2026-12-18..2026-12-03", "2026-12-03..2027-01-01", "x..y", "2026-12-01..2026-12-02..2026-12-03", null, 7]) assert.equal(m.readPeriod(bad, NOW), null);
});

test("periode: getypte datums en het label op de knop", () => {
  for (const text of ["3-12-2026", "03/12/2026", "3 dec 2026", "3 december 2026", "03122026", "3-12-26", "2026-12-03"]) assert.equal(m.typedDay(text), "2026-12-03", text);
  for (const text of ["", "3-12", "31-2-2026", "3 foo 2026", "morgen"]) assert.equal(m.typedDay(text), "", text);
  assert.equal(m.typedDay("5 maart 2026"), "2026-03-05");
  assert.equal(m.writtenDay("2026-12-03"), "3-12-2026");
  assert.equal(m.periodLabel("2026-12-03..2026-12-18"), "3 – 18 dec 2026");
  assert.equal(m.periodLabel("2026-12-03..2026-12-03"), "3 dec 2026");
  assert.equal(m.periodLabel("2025-12-30..2026-01-02"), "30 dec 2025 – 2 jan 2026");
  assert.equal(m.periodLabel("all"), "Alle tijd");
});

test("grafieken: per dag, week of maand, en elke meting telt één keer", () => {
  assert.equal(m.buckets("2026-12-01", "2026-12-18").unit, "day");
  assert.equal(m.buckets("2026-10-01", "2026-12-18").unit, "week");
  assert.equal(m.buckets("2025-01-01", "2026-12-18").unit, "month");
  const range = m.periodRange("2026-10-01..2026-12-18", NOW);
  const times = ["2026-10-01", "2026-10-25", "2026-12-18"].map((x) => new Date(x + "T23:30:00").getTime());
  const b = m.countBuckets([...times, NOW + 5], range);
  assert.equal(b.values.reduce((x, y) => x + y, 0), 3);
  assert.equal(b.values[0], 1);
  assert.equal(b.values.at(-1), 1);
});

// ---------- Social media ----------
const post = (day, over = {}) => ({ id: day, at: day + "T10:00:00", likes: 2, comments: 1, shares: 0, reach: 100, ...over });
const channel = (posts, over = {}) => ({ state: "connected", account: { name: "x", followers: 10, posts: posts.length }, posts, reachAvailable: true, ...over });
const off = { state: "not_connected", posts: [] };

test("social bereik: ook de einddatum telt, en een onvolledig cijfer zegt waarover het gaat", () => {
  const few = { instagram: channel([post("2026-12-15"), post("2026-12-05"), post("2026-11-28")]), facebook: off };
  const past = socialTotals(few, m.periodRange("2026-12-01..2026-12-10", NOW));
  assert.equal(past.posts, 1, "de post van 15 december valt erna");
  assert.equal(past.reach, 100);
  assert.equal(past.previousReach, 100);
  assert.equal(past.note, undefined);
  assert.equal(past.reachNote, undefined);

  // 50 posts gelezen, de oudste is van na het begin van de periode.
  const many = Array.from({ length: 50 }, (_, i) => post(m.shiftDay("2026-12-18", -i), i < 20 ? {} : { reach: undefined }));
  const long = socialTotals({ instagram: channel(many), facebook: off }, m.periodRange("90d", NOW));
  assert.equal(long.note, "over de laatste 50 posts");
  assert.equal(long.reach, 2000);
  assert.equal(long.reachNote, "over de laatste 20 posts");
  assert.equal(long.previousReach, null, "geen vergelijking met een onvolledige periode");
  assert.equal(long.previousPosts, null);
  assert.equal(socialTotals({ instagram: off, facebook: off }, m.periodRange("30d", NOW)), null);
});

// ---------- Oude indelingen ----------
test("oude indeling: verborgen blokken, breedtes, kerncijfers en volgorde gaan mee naar de secties", () => {
  const old = { order: ["contacts", "search", "overview", "inbox", "reviews", "todos", "channels", "content", "planning", "email", "agent", "website", "sources", "pages", "ads"], hidden: ["email", "agent"], sizes: { reviews: "m", todos: "s", search: "l" }, kpis: ["clicks", "rating", "contacts"] };
  const l = d.normalizeLayout(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(l.order, old.order, "de bewaarde volgorde zelf verandert niet");
  assert.deepEqual(l.hidden, old.hidden);
  assert.deepEqual(l.sizes, old.sizes);
  assert.deepEqual(d.shownKpis(l), old.kpis);
  assert.deepEqual(d.sectionsOf(l), ["figures", "today", "results", "mafix"]);
  assert.deepEqual(d.blocksIn(l, "today"), ["inbox", "todos", "planning"]);
  assert.deepEqual(d.blocksIn(l, "results"), ["search", "reviews", "channels"]);
  assert.deepEqual(d.blocksIn(l, "mafix"), ["contacts", "content"]);
  // Nog een keer bewaren en lezen verandert niets meer.
  assert.deepEqual(d.normalizeLayout(JSON.parse(JSON.stringify(l))), l);
});

test("secties: blokken blijven in hun sectie, secties schuiven als geheel, een lege sectie wordt overgeslagen", () => {
  const l = d.DEFAULT_LAYOUT;
  assert.equal(d.moveBlockTo(l, "todos", "reviews"), l, "niet naar een andere sectie");
  assert.deepEqual(d.blocksIn(d.stepBlock(l, "inbox", -1), "today"), ["todos", "inbox", "planning"]);
  assert.equal(d.stepBlock(l, "todos", -1), l);
  const up = d.moveSection(l, "results", -1);
  assert.deepEqual(d.sectionsOf(up), ["figures", "results", "today", "mafix"]);
  assert.deepEqual(d.normalizeLayout(JSON.parse(JSON.stringify(up))).sections, up.sections);
  const noToday = ["todos", "planning", "inbox"].reduce((x, id) => d.toggleBlock(x, id), l);
  assert.deepEqual(d.blocksIn(noToday, "today"), []);
  assert.equal(d.sectionsOf(d.moveSection(noToday, "results", -1))[0], "results");
  assert.deepEqual(d.sectionsOf(d.normalizeLayout({ sections: ["mafix", "mafix", "weg"] })), ["mafix", "figures", "today", "results"]);
});

test("breedtes: elke rij van de standaardindeling is vol", () => {
  const full = (widths, columns) => {
    let used = 0;
    for (const w of widths) {
      used += w;
      assert.ok(used <= columns, widths.join());
      if (used === columns) used = 0;
    }
    assert.equal(used, 0, widths.join());
  };
  for (const s of ["today", "results", "mafix"]) for (const columns of [2, 3]) full(d.spans(d.DEFAULT_LAYOUT, d.blocksIn(d.DEFAULT_LAYOUT, s), columns), columns);
  // Ook als er een blok wegvalt.
  full(d.spans(d.DEFAULT_LAYOUT, ["channels", "email", "search"], 3), 3);
  // Een gekozen breedte blijft zoals gekozen.
  const chosen = d.resizeBlock(d.DEFAULT_LAYOUT, "reviews", "s");
  assert.deepEqual(d.spans(chosen, ["reviews"], 3), [1]);
});

// ---------- /api/dashboard ----------
const at = (s) => Date.parse(s);
function server({ runs = [], deliveries = [], reviews = [], nextPageToken = null, rows = [] } = {}) {
  const asked = [];
  const src = (p) => path.resolve("src/lib/server", p + ".ts");
  const tables = {
    integration_connections: ["google_business", "google_search_console"].map((provider) => ({ workspace_id: "w", provider, status: "connected" })),
    seo_sites: [{ workspace_id: "w", host: "voorbeeld.test", gsc_property: "sc-domain:voorbeeld.test" }],
    email_campaign_runs: runs.map((r) => ({ workspace_id: "w", kind: "send", ...r })),
    email_deliveries: deliveries.map((x) => ({ workspace_id: "w", "email_campaign_runs.kind": "send", ...x })),
  };
  const HttpError = class extends Error { constructor(status, message) { super(message); this.status = status; } };
  const access = { HttpError, workspace: async () => ({ user: { id: "u" }, workspaceId: "w" }), limited: async () => {}, failure: (e) => Response.json({ error: e.message }, { status: e.status || 500 }) };
  const load = serverLoader({
    [src("access")]: access,
    [src("supabase")]: { adminClient: () => memoryDb(tables) },
    [src("workspace-store")]: { readWorkspace: async () => ({ posts: [], email: { campaigns: [] }, campaigns: [] }) },
    [src("google-business")]: { listGoogleReviews: async () => ({ reviews, averageRating: 4.5, totalReviewCount: 120, nextPageToken }) },
    [src("search-console")]: {
      SEARCH_LAG_DAYS: 3, SEARCH_MONTHS: 16,
      searchDaily: async (w, p, now) => (asked.push("daily"), { range: { start: "2026-10-22", end: "2026-12-16" }, daily: rows }),
      searchDays: async (w, p, start, end) => (asked.push(start + ".." + end), rows.filter((r) => r.date >= start && r.date <= end)),
    },
  });
  const { GET } = load("src/app/api/dashboard/route.ts");
  const { insights } = load("src/lib/server/insights.ts");
  return { asked, insights, get: (query = "") => GET(new Request("https://mafix.nl/api/dashboard" + query)) };
}
const value = (body, block, label) => body.blocks.find((b) => b.id === block).metrics.find((x) => x.label === label);

test("/api/dashboard zonder periode: hetzelfde antwoord als Inzichten, met de vaste periodes", async () => {
  const s = server({ rows: [{ date: "2026-12-10", clicks: 5, impressions: 50, position: 3 }] });
  const body = await (await s.get()).json();
  const same = await s.insights("w", Date.parse(body.generatedAt));
  const strip = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "syncedAt" ? undefined : v)));
  assert.deepEqual(strip(body), strip(same));
  assert.ok(s.asked.every((x) => x === "daily"));
  assert.match(body.blocks.find((b) => b.id === "search").period, /28 dagen/);
});

test("/api/dashboard met periode: telt binnen begin én einde en zegt eerlijk wat het dekt", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("2026-12-19T11:00:00Z") });
  const review = (day, reply) => ({ createTime: day + "T10:00:00Z", updateTime: day + "T10:00:00Z", reply });
  const delivery = (run, over) => ({ id: Math.random(), email_campaign_run_id: run.startsWith("2026-12-05") ? "a" : "b", "email_campaign_runs.created_at": run, updated_at: run, ...over });
  const s = server({
    rows: ["2026-11-29", "2026-12-04", "2026-12-08", "2026-12-14"].map((date) => ({ date, clicks: 5, impressions: 50, position: 3 })),
    reviews: [review("2026-12-15"), review("2026-12-05"), review("2026-11-28", {})], nextPageToken: "meer",
    runs: [{ id: "a", sent: 2, created_at: "2026-12-05T10:00:00.000Z" }, { id: "b", sent: 9, created_at: "2026-12-15T10:00:00.000Z" }],
    deliveries: [delivery("2026-12-05T10:00:00.000Z", { status: "delivered", opened_at: "2026-12-16", clicked_at: null }), delivery("2026-12-05T10:00:00.000Z", { status: "delivered", opened_at: null, clicked_at: null }), delivery("2026-12-15T10:00:00.000Z", { status: "delivered", opened_at: "2026-12-16", clicked_at: null })],
  });
  const body = await (await s.get("?from=2026-12-01&to=2026-12-10")).json();
  assert.deepEqual(s.asked, ["2026-11-21..2026-12-10"]);
  assert.deepEqual([value(body, "search", "Klikken").value, value(body, "search", "Klikken").previous], [10, 5]);
  assert.equal(value(body, "reviews", "Nieuwe reviews").value, 1);
  assert.equal(value(body, "reviews", "Nieuwe reviews").previous, null, "de reviews van ervoor zijn niet allemaal gelezen");
  assert.equal(value(body, "reviews", "Onbeantwoord").note, "van de laatste 50 reviews");
  assert.deepEqual(["Verstuurd", "Afgeleverd", "Geopend (indicatie)"].map((x) => value(body, "email", x).value), [2, 2, 1]);

  const all = await (await s.get("?from=all&to=2026-12-19")).json();
  const search = all.blocks.find((b) => b.id === "search");
  assert.deepEqual(search.range, { start: "2026-11-29", end: "2026-12-16" }, "vanaf de eerste dag met gegevens");
  assert.equal(value(all, "search", "Klikken").previous, null);
  assert.equal(value(all, "email", "Verstuurd").value, 11);
  assert.equal(value(all, "reviews", "Nieuwe reviews").note, "van de laatste 50 reviews");
  // Een dag die Google nog niet heeft: geen nul, maar geen meting.
  const today = await (await s.get("?from=2026-12-19&to=2026-12-19")).json();
  assert.equal(today.blocks.find((b) => b.id === "search").reasonCode, "no_measurements");
});

test("/api/dashboard weigert een ongeldige periode", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: at("2026-12-19T11:00:00Z") });
  const s = server();
  for (const q of ["?from=2026-12-03", "?to=2026-12-03", "?from=2026-02-31&to=2026-03-02", "?from=2026-12-10&to=2026-12-01", "?from=2026-12-10&to=2026-12-20", "?from=all&to=x", "?from=2026-12-01&to=2026-12-02&compare=jaar"]) {
    const r = await s.get(q);
    assert.equal(r.status, 400, q);
    assert.ok((await r.json()).error.length > 10);
  }
  assert.deepEqual(s.asked, []);
});
