import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { serverLoader } from "./helpers/server-loader.mjs";
import { summarize, mavixResult, nextFollowers, goalOf, isGoal, DEFAULT_GOAL, MEMORY, memoryOf } from "../src/lib/content-memory.ts";

// Mafix memory: content_performance + content_memory, database mocked.
const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (d, h = 9) => {
  const x = new Date(NOW.getTime() - d * 86400000);
  x.setUTCHours(h, 0, 0, 0);
  return x.toISOString();
};
const post = (id, d, likes, comments, extra = {}) => ({ id, platform: "instagram", at: ago(d), format: "photo", caption: "Post " + id, permalink: "", likes, comments, mavix: false, ...extra });
const MIXED = [
  post("r1", 3, 300, 40, { format: "reel", caption: "Wat vind jij van ons nieuwe brood?", mavix: true }),
  post("r2", 10, 260, 30, { format: "reel", caption: "Welke kies jij?", mavix: true }),
  post("r3", 15, 200, 20, { format: "reel", caption: "Wie proeft mee?", mavix: true }),
  post("p1", 5, 20, 1),
  post("p2", 12, 18, 0),
  post("p3", 20, 25, 2),
];

test("goal: default is views and followers, two goals", () => {
  assert.equal(DEFAULT_GOAL, "growth");
  assert.equal(goalOf("growth").label, "Meer weergaven en volgers");
  assert.equal(goalOf("nonsense").id, "growth");
  assert.ok(isGoal("engagement"));
  assert.ok(!isGoal("customers"));
});

test("summary: short Dutch lines from measured posts; nothing below the minimum", () => {
  assert.deepEqual(summarize([post("a", 3, 1, 0)], NOW), []);
  const s = summarize(MIXED, NOW);
  assert.ok(s.length >= 2 && s.length <= 6, s.join("\n"));
  assert.ok(s.some((l) => l.startsWith("Instagram: Reels werken bij jou het best.")), s.join("\n"));
  assert.ok(s.some((l) => l.includes("onderwerpen die goed liepen") && l.includes("Wat vind jij")));
  for (const l of s) assert.ok(l.length <= 300);
});

test("Resultaat met Mafix: Mafix posts against the rest, followers since first measurement", () => {
  const followers = nextFollowers(nextFollowers({}, { instagram: 1000 }, new Date("2026-12-01T10:00:00Z")), { instagram: 1080, facebook: 50 }, NOW);
  assert.deepEqual(followers.instagram, { first: 1000, firstAt: "2026-12-01T10:00:00.000Z", latest: 1080, latestAt: NOW.toISOString() });
  const r = mavixResult(MIXED, followers, NOW);
  assert.deepEqual([r.mavix.posts, r.other.posts], [3, 3]);
  assert.ok(r.difference > 100);
  assert.deepEqual(r.followers.map((f) => [f.platform, f.change]), [["instagram", 80]]);
  // Facebook was first measured just now: no change shown yet.
  assert.equal(r.followers.length, 1);
  // Too few on one side: no percentage.
  assert.equal(mavixResult(MIXED.slice(0, 4), {}, NOW).difference, null);
  // Invalid counts are ignored, the first measurement is kept.
  assert.deepEqual(nextFollowers(followers, { instagram: null, facebook: -3 }, NOW), followers);
});

function fakeDb({ fail = false, memory = null, pubs = [{ media_id: "m1" }] } = {}) {
  const writes = [];
  const from = (table) => {
    const q = {
      _f: {},
      select() { return q; },
      eq() { return q; },
      not() { return q; },
      gte() { return q; },
      order() { return q; },
      limit() { return Promise.resolve(fail ? { data: null, error: { code: "42P01" } } : table === "instagram_publications" ? { data: pubs, error: null } : { data: writes.filter((w) => w.table === "content_performance").flatMap((w) => w.rows), error: null }); },
      maybeSingle() { return Promise.resolve(fail ? { data: null, error: { code: "42P01" } } : table === "business_profiles" ? { data: { data: { profile: { name: "Bakkerij" } } }, error: null } : { data: memory, error: null }); },
      upsert(rows, opts) { writes.push({ table, rows: Array.isArray(rows) ? rows : [rows], opts }); return Promise.resolve({ error: fail ? { code: "42P01" } : null }); },
    };
    return q;
  };
  return { db: { from }, writes };
}
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const loadMemory = (db) => serverLoader({ "./supabase": { adminClient: () => db } })("src/lib/server/content-memory.ts");

test("recordPerformance: stores numbers, marks Mafix posts, keeps the goal, refreshes the summary", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { db, writes } = fakeDb({ memory: { goal: "engagement", summary: [], followers: { instagram: { first: 900, firstAt: "2026-11-01T00:00:00.000Z", latest: 950, latestAt: "2026-12-01T00:00:00.000Z" } }, summarized_at: null } });
  const mem = loadMemory(db);
  const ig = [{ ...MIXED[0], id: "m1" }, ...MIXED.slice(1)].map(({ mavix, ...p }) => p);
  await mem.recordPerformance("ws", { instagram: { state: "connected", account: { name: "@b", followers: 1000, posts: 6 }, posts: ig, reachAvailable: false }, facebook: { state: "not_connected", posts: [], reachAvailable: false }, fetchedAt: NOW.toISOString() });
  const perf = writes.find((w) => w.table === "content_performance");
  assert.equal(perf.opts.onConflict, "workspace_id,platform,external_id");
  assert.equal(perf.rows.length, 6);
  assert.equal(perf.rows.find((r) => r.external_id === "m1").made_with_mavix, true);
  assert.equal(perf.rows.filter((r) => r.made_with_mavix).length, 1);
  const memRow = writes.find((w) => w.table === "content_memory").rows[0];
  assert.equal(memRow.goal, "engagement");
  assert.equal(memRow.followers.instagram.first, 900);
  assert.equal(memRow.followers.instagram.latest, 1000);
  assert.ok(Array.isArray(memRow.summary));
});

test("before the migration: nothing breaks, memory is simply absent", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const mem = loadMemory(fakeDb({ fail: true }).db);
  await mem.recordPerformance("ws", { instagram: { state: "connected", posts: [MIXED[0]] }, facebook: { state: "not_connected", posts: [] }, fetchedAt: "" });
  assert.equal(await mem.memoryFor("ws"), null);
  const view = await mem.memoryView("ws");
  assert.equal(view.available, false);
  assert.equal(view.goal, "growth");
  assert.ok(warn.mock.callCount() >= 1);
});

test("every generation gets the goal and summary through storedProfile and businessContext", async () => {
  const { db } = fakeDb({ memory: { goal: "growth", summary: ["Instagram: Reels werken bij jou het best."], followers: {}, summarized_at: null } });
  const mem = loadMemory(db);
  const { storedProfile } = serverLoader({ "./supabase": { adminClient: () => db }, "./access": { HttpError }, "./content-memory": mem })("src/lib/server/stored-profile.ts");
  const profile = await storedProfile("ws");
  assert.equal(profile.name, "Bakkerij");
  assert.deepEqual(memoryOf(profile).summary, ["Instagram: Reels werken bij jou het best."]);
  assert.equal(JSON.stringify(profile), JSON.stringify({ name: "Bakkerij" }), "memory is never serialised back into the profile");
  assert.ok(profile[MEMORY]);
  const ai = serverLoader({ "./access": { HttpError }, "./openai": { aiConfigured: () => false } })("src/lib/server/ai.ts");
  const ctx = ai.businessContext(profile);
  assert.match(ctx.content_goal, /views and followers/);
  assert.deepEqual(ctx.what_worked_before, ["Instagram: Reels werken bij jou het best."]);
  assert.match(ai.BRAND_RULE, /Never quote their numbers/);
  const plain = ai.businessContext({ name: "Bakkerij" });
  assert.equal(plain.content_goal, undefined);
  assert.equal(plain.what_worked_before, undefined);
});

test("migration is additive with RLS; goal route is owner/admin", () => {
  const sql = fs.readFileSync("supabase/migrations/20261213010821_content_memory.sql", "utf8");
  const code = sql.replace(/--.*$/gm, "").replace(/on delete cascade/g, "");
  assert.doesNotMatch(code, /\bdrop\b|\bdelete\b|\btruncate\b|\balter table public\.(?!content_)/i);
  assert.match(code, /alter table public\.content_performance enable row level security/);
  assert.match(code, /alter table public\.content_memory enable row level security/);
  assert.match(code, /member_role\(workspace_id\) is not null/);
  const route = fs.readFileSync("src/app/api/social/memory/route.ts", "utf8");
  assert.match(route, /workspace\(\["OWNER", "ADMIN"\]\)/);
  assert.match(route, /sameOrigin\(request\)/);
});
