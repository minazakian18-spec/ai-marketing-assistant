import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { serverLoader } from "./helpers/server-loader.mjs";
import { rankPosts, opportunities, weekly, trend, comparable, interactions, MIN_POSTS } from "../src/lib/social-analysis.ts";

// Social media insights: analysis on measured numbers only, Meta mocked (no network).
const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (days, hourUtc = 9) => {
  const d = new Date(NOW.getTime() - days * 86400000);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
};
const post = (id, days, likes, comments, extra = {}) => ({ id, platform: "instagram", at: ago(days), format: "photo", caption: "Post " + id, permalink: "https://instagram.com/p/" + id, likes, comments, ...extra });

test("too few posts: no ranking and no opportunities (nothing invented)", () => {
  const posts = [post("a", 3, 10, 1), post("b", 5, 4, 0)];
  assert.equal(MIN_POSTS, 3);
  assert.deepEqual(rankPosts(posts, NOW), { best: [], worst: [], typical: 0 });
  assert.deepEqual(opportunities(posts, "instagram", NOW), []);
});

test("posts younger than a day or older than 90 days are not compared", () => {
  const posts = [post("new", 0.2, 500, 50), post("old", 120, 900, 90), post("a", 3, 10, 1)];
  assert.deepEqual(comparable(posts, NOW).map((p) => p.id), ["a"]);
});

test("best and worst posts carry reasons from the real numbers", () => {
  const posts = [
    post("r1", 3, 300, 40, { format: "reel", caption: "Wat vind jij?" }),
    post("r2", 10, 260, 30, { format: "reel", caption: "Welke kies jij?" }),
    post("p1", 5, 20, 1),
    post("p2", 12, 18, 0),
    post("p3", 20, 25, 2),
    post("p4", 26, 15, 1),
  ];
  const { best, worst, typical } = rankPosts(posts, NOW);
  assert.equal(best.length, 3);
  assert.equal(worst.length, 3);
  assert.equal(best[0].id, "r1");
  assert.equal(worst[0].id, "p4");
  assert.ok(typical > 0);
  assert.ok(best[0].reasons.some((r) => r.startsWith("Reels krijgen bij jou gemiddeld") && r.endsWith("meer interactie.")), best[0].reasons.join(" | "));
  assert.ok(best[0].reasons.some((r) => r.includes("vraag")));
  assert.ok(worst[0].reasons.some((r) => /^Foto's krijgen bij jou gemiddeld \d{1,2}% minder interactie\.$/.test(r)), worst[0].reasons.join(" | "));
  for (const p of [...best, ...worst]) assert.ok(p.reasons.length >= 1 && p.reasons.length <= 3);
  assert.equal(interactions(posts[0]), 340);
});

test("opportunities link to Content Studio or Video Studio", () => {
  const posts = [
    post("r1", 3, 300, 40, { format: "reel", caption: "Wat vind jij?" }),
    post("r2", 10, 260, 30, { format: "reel", caption: "Welke kies jij?" }),
    post("p1", 5, 20, 1),
    post("p2", 12, 18, 0),
    post("p3", 20, 25, 2),
  ];
  const ops = opportunities(posts, "instagram", NOW);
  const format = ops.find((o) => o.id === "format");
  assert.ok(format);
  assert.equal(format.href, "/media");
  const follow = ops.find((o) => o.id === "follow-up");
  assert.ok(follow.href.startsWith("/studio/maken?"));
  assert.match(new URL(follow.href, "http://x").searchParams.get("brief"), /Wat vind jij\?/);
  for (const o of ops) assert.ok(o.href.startsWith("/studio") || o.href === "/media", o.href);
  const fb = opportunities(posts.map((p) => ({ ...p, platform: "facebook", format: "photo" })), "facebook", NOW);
  for (const o of fb.filter((x) => x.href.startsWith("/studio/maken"))) assert.match(o.href, /platform=facebook/);
});

test("weekly growth and 30-day trend", () => {
  const posts = [post("a", 2, 10, 0), post("b", 3, 20, 0), post("c", 40, 5, 0), post("d", 45, 5, 0)];
  const w = weekly(posts, NOW);
  assert.equal(w.length, 8);
  assert.equal(w.reduce((a, x) => a + x.posts, 0), 4);
  const t = trend(posts, NOW);
  assert.equal(t.posts, 2);
  assert.equal(t.previousPosts, 2);
  assert.equal(t.change, 200);
  assert.equal(trend([], NOW), null);
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function load({ ig, fb, scopes = ["instagram_basic", "pages_show_list"], igFails = false }) {
  const calls = [];
  const recorded = [];
  const meta = {
    graph: (p) => "https://graph.facebook.com/v25.0" + p,
    igGraph: (p) => "https://graph.instagram.com/v25.0" + p,
    facebookPageId: (c) => c.metadata?.pageId || "",
    metaJson: async (url, init) => {
      calls.push({ url, auth: init?.headers?.Authorization });
      if (igFails && url.includes("/1789")) throw new HttpError(409, "Verbind Instagram opnieuw.");
      if (url.includes("/1789?fields=")) return { username: "bakkerij", followers_count: 1234, media_count: 2 };
      if (url.includes("/1789/media?")) return { data: [{ id: "m1", media_type: "VIDEO", media_product_type: "REELS", timestamp: "2026-12-01T10:00:00+0000", permalink: "https://www.instagram.com/reel/x/", thumbnail_url: "https://cdn/x.jpg", like_count: 40, comments_count: 3, caption: "Hoi" }, { id: "m2", media_type: "IMAGE", timestamp: "2026-12-02T10:00:00+0000", comments_count: 1 }] };
      if (url.includes("/m1/insights")) return { data: [{ name: "reach", values: [{ value: 900 }] }] };
      if (url.includes("/m2/insights")) throw new HttpError(400, "nee");
      if (url.includes("/555?fields=")) return { name: "Bakkerij", followers_count: 321 };
      if (url.includes("/555/published_posts?")) return { data: [{ id: "555_1", created_time: "2026-12-03T10:00:00+0000", message: "Vers brood", permalink_url: "https://facebook.com/1", full_picture: "https://cdn/p.jpg", shares: { count: 2 }, reactions: { summary: { total_count: 12 } }, comments: { summary: { total_count: 4 } } }] };
      throw new Error("unexpected " + url);
    },
    metaConnection: async () => {
      if (!ig) throw new HttpError(409, "Verbind eerst dit kanaal.");
      return { creds: { access_token: "PAGE_TOKEN" }, c: { provider_account_id: "1789", scopes, metadata: { authMode: "facebook", pageId: "555" } } };
    },
  };
  const mod = serverLoader({ "./access": { HttpError }, "./meta": meta, "./facebook-page": { facebookPublishTarget: async () => (fb ? { pageId: "555", token: "FB_TOKEN" } : null) }, "./content-memory": { recordPerformance: async (ws, data) => recorded.push([ws, data.fetchedAt]) } })("src/lib/server/social-insights.ts");
  return { mod, calls, recorded };
}

test("server: reads real Instagram and Facebook numbers with the stored tokens", async () => {
  const { mod, calls, recorded } = load({ ig: true, fb: true });
  const r = await mod.socialInsights("ws-1");
  assert.equal(r.instagram.state, "connected");
  assert.deepEqual(r.instagram.account, { name: "@bakkerij", followers: 1234, posts: 2 });
  assert.equal(r.instagram.reachAvailable, false);
  assert.equal(r.instagram.posts[0].format, "reel");
  assert.equal(r.instagram.posts[0].thumb, "https://cdn/x.jpg");
  assert.equal(r.instagram.posts[1].likes, 0);
  assert.equal(r.instagram.posts[0].reach, undefined);
  assert.ok(!calls.some((c) => c.url.includes("/insights")), "no insights calls without the permission");
  assert.equal(r.facebook.state, "connected");
  assert.deepEqual(r.facebook.account, { name: "Bakkerij", followers: 321, posts: null });
  assert.deepEqual([r.facebook.posts[0].likes, r.facebook.posts[0].comments, r.facebook.posts[0].shares], [12, 4, 2]);
  assert.ok(calls.filter((c) => c.url.includes("/555")).every((c) => c.auth === "Bearer FB_TOKEN"));
  assert.ok(calls.filter((c) => c.url.includes("/1789")).every((c) => c.auth === "Bearer PAGE_TOKEN"));
  // Cached for a few minutes; ?vernieuwen=1 forces a new read.
  const n = calls.length;
  await mod.socialInsights("ws-1");
  assert.equal(calls.length, n);
  // Mavix memory is fed once per real Meta read, not from the cache.
  assert.equal(recorded.length, 1);
  await mod.socialInsights("ws-1", { fresh: true });
  assert.ok(calls.length > n);
});

test("server: reach only with the insights permission; refusals leave reach out", async () => {
  const { mod } = load({ ig: true, fb: false, scopes: ["instagram_basic", "instagram_manage_insights"] });
  const r = await mod.socialInsights("ws-2");
  assert.equal(r.instagram.reachAvailable, true);
  assert.equal(r.instagram.posts[0].reach, 900);
  assert.equal(r.instagram.posts[1].reach, undefined);
  // Facebook falls back to the Page behind the Instagram connection.
  assert.equal(r.facebook.state, "connected");
});

test("server: not connected and errors are honest states", async () => {
  const none = await load({ ig: false, fb: false }).mod.socialInsights("ws-3");
  assert.equal(none.instagram.state, "not_connected");
  assert.equal(none.instagram.posts.length, 0);
  assert.equal(none.facebook.state, "not_connected");
  const broken = await load({ ig: true, fb: false, igFails: true }).mod.socialInsights("ws-4");
  assert.equal(broken.instagram.state, "error");
  assert.equal(broken.instagram.message, "Verbind Instagram opnieuw.");
});

test("Social page shows the insights dashboard and no sample numbers", () => {
  const ws = fs.readFileSync("src/components/instagram/workspace.tsx", "utf8");
  assert.match(ws, /<SocialInsightsDashboard \/>/);
  const dash = fs.readFileSync("src/components/social/insights-dashboard.tsx", "utf8");
  assert.match(dash, /Maak dit in Content Studio/);
  assert.match(dash, /Geen cijfers in de testmodus/);
  const route = fs.readFileSync("src/app/api/social/insights/route.ts", "utf8");
  assert.match(route, /await workspace\(\)/);
  assert.match(route, /private, no-store/);
});
