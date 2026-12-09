import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";

// Google reviews in the database (src/lib/server/review-cache.ts): the
// Reviews page reads one fast query instead of walking every Google page on
// each cold load. Google is mocked; the database is the in-memory fixture.

const origin = "https://mavix.webbo-solutions.nl";
const MANAGE = "https://www.googleapis.com/auth/business.manage";
const REVIEWS = "https://mybusiness.googleapis.com/v4/accounts/1/locations/11/reviews";
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
const at = (n) => new Date(Date.UTC(2026, 10, 1) + n * 3600_000).toISOString();
const review = (n, replied = false) => ({
  name: "accounts/1/locations/11/reviews/r" + n,
  reviewId: "r" + n,
  reviewer: { displayName: "Gast " + n },
  starRating: "FIVE",
  comment: "Review nummer " + n,
  createTime: at(n),
  updateTime: at(n),
  ...(replied ? { reviewReply: { comment: "Dank!", updateTime: at(n + 1) } } : {}),
});

function setup(t, { count = 120, tablesMissing = false } = {}) {
  process.env.OAUTH_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  const tables = {
    workspace_members: [{ user_id: "u1", workspace_id: "w1", role: "OWNER", created_at: "1" }],
    workspaces: [{ id: "w1", deleted_at: null, access_status: "approved" }],
    integration_connections: [],
    audit_logs: [],
  };
  const base = memoryDb(tables, { uuid: true });
  // Without the migration, PostgREST answers PGRST205 for the cache tables.
  const db = tablesMissing
    ? {
        ...base,
        from: (table) =>
          table.startsWith("google_review")
            ? new Proxy({}, { get: (_, k) => (k === "then" ? (ok) => ok({ data: null, error: { code: "PGRST205", message: "missing" } }) : () => db.from(table)) })
            : base.from(table),
      }
    : base;
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  const { encrypt } = load("src/lib/server/crypto.ts");
  tables.integration_connections.push({
    id: "c1",
    workspace_id: "w1",
    provider: "google_business",
    status: "connected",
    scopes: ["openid", "email", MANAGE],
    encrypted_credentials: encrypt({ access_token: "access-fixture", refresh_token: "refresh-fixture", expires_in: 3600 }, "w1:google_business"),
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    connection_generation: "g1",
    provider_account_id: "g",
    account_email: "o@r.nl",
    display_name: "Trattoria Gouda",
    connected_user: "u1",
    metadata: { account: "accounts/1", location: "locations/11", locationTitle: "Trattoria Gouda" },
  });
  // Newest first, 50 per page, like Google with orderBy=updateTime desc.
  const google = { reviews: Array.from({ length: count }, (_, i) => review(count - i)), calls: 0 };
  t.mock.method(globalThis, "fetch", async (url) => {
    const u = new URL(String(url));
    if (u.origin + u.pathname !== REVIEWS) throw new Error("Unexpected fixture request " + u);
    google.calls++;
    const start = Number(u.searchParams.get("pageToken") || 0);
    const size = Number(u.searchParams.get("pageSize"));
    const slice = google.reviews.slice(start, start + size);
    const next = start + size < google.reviews.length ? String(start + size) : undefined;
    return json({ reviews: slice, averageRating: 4.6, totalReviewCount: google.reviews.length, ...(next ? { nextPageToken: next } : {}) });
  });
  t.mock.method(console, "info", () => {});
  return { tables, google, cache: load("src/lib/server/review-cache.ts") };
}

test("review cache: the first sync stores every review; the copy is then read without calling Google", async (t) => {
  const f = setup(t);
  const run = await f.cache.syncReviews("w1");
  assert.deepEqual([run.saved, run.full, run.complete], [120, true, true]);
  assert.equal(f.google.calls, 3, "three Google pages of 50");
  f.google.calls = 0;
  const read = await f.cache.readCachedReviews("w1");
  assert.equal(read.reviews.length, 120);
  assert.equal(read.reviews[0].id, "r120", "newest first");
  assert.equal(f.google.calls, 0, "reading the copy never calls Google");
  assert.ok(f.cache.cacheIsFresh(read.state, read.location, read.generation));
  assert.ok(!f.cache.cacheIsFresh(read.state, read.location, read.generation, Date.now() + 11 * 60_000), "stale after 10 minutes");
  const shaped = f.cache.shape(read.reviews, read.state, false);
  assert.deepEqual([shaped.averageRating, shaped.totalReviewCount, shaped.complete, shaped.source], [4.6, 120, true, "cache"]);
});

test("review cache: a refresh only reads Google until it reaches known reviews, and keeps drafts", async (t) => {
  const f = setup(t);
  await f.cache.syncReviews("w1");
  assert.ok(await f.cache.saveDraft("w1", (await f.cache.readCachedReviews("w1")).reviews.find((r) => r.id === "r5"), "Voorstel voor r5"));
  f.google.reviews.unshift(review(121), review(122));
  f.google.calls = 0;
  const run = await f.cache.syncReviews("w1");
  assert.equal(run.full, false);
  assert.equal(f.google.calls, 1, "one page is enough: it already reaches stored reviews");
  const read = await f.cache.readCachedReviews("w1");
  assert.equal(read.reviews.length, 122);
  assert.equal(read.reviews.find((r) => r.id === "r5").draft.comment, "Voorstel voor r5", "a sync never drops a prepared reply");
});

test("review cache: a reply on Google removes the draft; a full sync removes deleted reviews", async (t) => {
  const f = setup(t, { count: 60 });
  await f.cache.syncReviews("w1");
  const r10 = (await f.cache.readCachedReviews("w1")).reviews.find((r) => r.id === "r10");
  await f.cache.saveDraft("w1", r10, "Voorstel");
  await f.cache.cacheReply("w1", "r10", { comment: "Zelf geantwoord", updateTime: at(99) });
  const after = (await f.cache.readCachedReviews("w1")).reviews.find((r) => r.id === "r10");
  assert.deepEqual([after.reply.comment, after.draft], ["Zelf geantwoord", null]);
  // A review that was answered on Google keeps no draft after the next sync either.
  await f.cache.saveDraft("w1", (await f.cache.readCachedReviews("w1")).reviews.find((r) => r.id === "r20"), "Voorstel");
  f.google.reviews = f.google.reviews.filter((r) => r.reviewId !== "r30").map((r) => (r.reviewId === "r20" ? review(20, true) : r));
  await f.cache.syncReviews("w1", { full: true, now: Date.now() + 1000 });
  const read = await f.cache.readCachedReviews("w1");
  assert.equal(read.reviews.length, 59, "r30 was removed on Google");
  assert.equal(read.reviews.find((r) => r.id === "r20").draft, null);
  assert.equal(await f.cache.saveDraft("w1", read.reviews.find((r) => r.id === "r20"), "Nog een voorstel"), false, "never a draft on an answered review");
});

test("review cache: one sync per workspace at a time (lease); a quick first fill reads one page", async (t) => {
  const f = setup(t);
  const [a, b] = await Promise.all([f.cache.syncReviews("w1", { maxPages: 1 }), f.cache.syncReviews("w1", { maxPages: 1 })]);
  assert.equal([a, b].filter(Boolean).length, 1, "the second run finds the lease taken");
  const done = a || b;
  assert.deepEqual([done.saved, done.complete], [50, false]);
  assert.equal(f.tables.google_review_sync[0].lease_until, null, "the lease is released");
  const rest = await f.cache.syncReviews("w1");
  assert.deepEqual([rest.full, rest.complete], [true, true], "an incomplete copy is completed with a full walk");
  assert.equal((await f.cache.readCachedReviews("w1")).reviews.length, 120);
});

test("review cache: without the migration the page falls back to Google directly and no AI draft is made", async (t) => {
  const f = setup(t, { tablesMissing: true });
  assert.equal(await f.cache.readCachedReviews("w1"), null);
  assert.equal(await f.cache.syncReviews("w1"), null);
  assert.equal(await f.cache.cacheReady(), false);
  const route = fs.readFileSync("src/app/api/reviews/all/route.ts", "utf8");
  assert.match(route, /if \(!cached\) return NextResponse\.json\(await listAllGoogleReviews/);
  assert.match(route, /after\(/, "stale copies are refreshed after the response");
});

test("Reviews UI: skeletons, lazy list, one-frame search field and the side panel with progress and Alles goedkeuren", () => {
  const live = fs.readFileSync("src/components/review/live.tsx", "utf8");
  assert.match(live, /IntersectionObserver/);
  assert.match(live, /ReviewsSkeleton/);
  assert.match(live, /rvl-search-input/);
  const bulk = fs.readFileSync("src/components/review/bulk-reply.tsx", "utf8");
  assert.match(bulk, /<aside[^>]*className="rvb"/);
  assert.doesNotMatch(bulk, /showModal/, "no native dialog (Tailwind's margin reset put it in the top-left corner)");
  assert.match(bulk, /van \{total\} afgehandeld/);
  assert.match(bulk, /Alles goedkeuren/);
  assert.match(bulk, /Overslaan/);
  assert.match(bulk, /!i\.sensitive/, "sensitive reviews are not part of Alles goedkeuren");
  const css = fs.readFileSync("src/app/app-theme.css", "utf8");
  assert.match(css, /\.app-shell aside\.rvb \{[^}]*position: fixed;[^}]*right: 0;/);
  assert.match(css, /\.rvl-search:focus-within/);
});
