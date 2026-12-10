import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";
import { postPlatforms, platformsLabel, facebookText, facebookProblems, socialProblems, socialFieldsValid, FACEBOOK_TEXT_LIMIT, formatFor, forPlatform } from "../src/lib/social-platforms.ts";
import { toCalendarItems, matchesChannel, channelLabel } from "../src/lib/calendar-data.ts";
import { reallyPublished } from "../src/lib/instagram-publish.ts";

const photo = "data:image/jpeg;base64,AAAA";
const base = { id: "p1", prompt: "", caption: "Nieuw op de kaart", hashtags: "#lunch", status: "approved", date: "2026-12-20T12:00", createdAt: "2026-12-01T10:00:00Z", variant: 0, contentType: "Post", source: "manual", media: [photo] };

test("older posts without platforms are Instagram posts", () => {
  assert.deepEqual(postPlatforms({}), ["instagram"]);
  assert.deepEqual(postPlatforms({ platforms: ["facebook"] }), ["facebook"]);
  assert.deepEqual(postPlatforms({ platforms: ["instagram", "facebook", "facebook"] }), ["instagram", "facebook"]);
  assert.equal(platformsLabel(["instagram", "facebook"]), "Instagram en Facebook");
});

test("Facebook uses its own text, else the Instagram caption with hashtags", () => {
  assert.match(facebookText(base), /Nieuw op de kaart[\s\S]*#lunch/);
  const own = facebookText({ ...base, facebookCaption: "  Bekijk het menu: https://voorbeeld.nl/menu  " });
  assert.equal(own, "Bekijk het menu: https://voorbeeld.nl/menu");
});

test("Facebook-only posts do not need Instagram's rules; text alone is enough", () => {
  const textOnly = { ...base, media: [], platforms: ["facebook"] };
  assert.deepEqual(facebookProblems(textOnly), []);
  assert.deepEqual(socialProblems(textOnly), []);
  // Instagram still needs a photo.
  assert.ok(socialProblems({ ...textOnly, platforms: ["instagram"] }).length > 0);
  // Both: problems are prefixed per platform.
  const both = socialProblems({ ...textOnly, platforms: ["instagram", "facebook"] });
  assert.ok(both.length > 0 && both.every((m) => m.startsWith("Instagram: ")));
});

test("Facebook limits: no video, max 10 photos, text limit", () => {
  assert.ok(facebookProblems({ ...base, media: ["data:video/mp4;base64,AAAA"] }).some((m) => /Video/.test(m)));
  assert.ok(facebookProblems({ ...base, media: Array(11).fill(photo) }).some((m) => /10 foto/.test(m)));
  assert.ok(facebookProblems({ ...base, facebookCaption: "x".repeat(FACEBOOK_TEXT_LIMIT + 1) }).some((m) => /tekens/.test(m)));
  assert.ok(facebookProblems({ ...base, media: [], caption: "", hashtags: "" }).length > 0);
});

test("stored Facebook fields are validated", () => {
  assert.equal(socialFieldsValid({}), true);
  assert.equal(socialFieldsValid({ platforms: ["facebook"], facebookCaption: "Hoi" }), true);
  assert.equal(socialFieldsValid({ platforms: [] }), false);
  assert.equal(socialFieldsValid({ platforms: ["tiktok"] }), false);
  assert.equal(socialFieldsValid({ facebookCaption: 5 }), false);
});

test("a Facebook publication counts as really published", () => {
  assert.equal(reallyPublished({ ...base, status: "published" }), false);
  assert.equal(reallyPublished({ ...base, status: "published", facebook: { postId: "1_2", publishedAt: "2026-12-01T10:00:00Z" } }), true);
});

test("calendar: platforms, Facebook filter and label", () => {
  const ws = { posts: [{ ...base, id: "ig" }, { ...base, id: "fb", platforms: ["facebook"] }, { ...base, id: "both", platforms: ["instagram", "facebook"] }] };
  const items = toCalendarItems(ws);
  const byId = (id) => items.find((i) => i.id === "post-" + id);
  assert.deepEqual(byId("fb").platforms, ["facebook"]);
  assert.equal(channelLabel(byId("both")), "Instagram en Facebook");
  assert.deepEqual(items.filter((i) => matchesChannel(i, "Facebook")).map((i) => i.id).sort(), ["post-both", "post-fb"]);
  assert.deepEqual(items.filter((i) => matchesChannel(i, "Instagram")).map((i) => i.id).sort(), ["post-both", "post-ig"]);
  const published = toCalendarItems({ posts: [{ ...base, status: "published", platforms: ["facebook"], facebook: { postId: "1_2", publishedAt: "x" } }] })[0];
  assert.equal(published.simulated, false);
});

test("server: Page permissions, waiting state and an unapplied migration are handled", () => {
  const src = fs.readFileSync("src/lib/server/facebook-page.ts", "utf8");
  for (const scope of ["pages_show_list", "pages_manage_posts", "pages_read_engagement"]) assert.ok(src.includes(`"${scope}"`), scope);
  assert.match(src, /pending=facebook/);
  assert.match(src, /awaiting_meta/);
  assert.match(src, /23514/);
  // Page tokens never go to the browser.
  assert.match(src, /map\(\(p\) => \(\{ id: p\.id, name: p\.name, category: p\.category \|\| "" \}\)\)/);
  const sql = fs.readFileSync("supabase/migrations/20261209150000_facebook_page_provider.sql", "utf8");
  for (const p of ["google_business", "gmail", "instagram", "google_calendar", "messenger", "whatsapp", "google_search_console", "google_ads", "google_analytics", "facebook"]) assert.ok(sql.includes(`'${p}'`), p);
});

test("Facebook status: 'Goedkeuring vereist' only after a real attempt without approval; expiry and missing permissions are named", async () => {
  const env = { ...process.env };
  Object.assign(process.env, { META_CLIENT_ID: "1", META_CLIENT_SECRET: "x", OAUTH_ENCRYPTION_KEY: "k".repeat(44) });
  delete process.env.META_FACEBOOK_PAGES_APPROVED;
  try {
    const WS = "11111111-1111-4111-8111-111111111111";
    const tables = { integration_connections: [] };
    const db = memoryDb(tables);
    const load = serverLoader({ [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => "https://mavix.test" } });
    const { facebookStatus } = load("src/lib/server/facebook-page.ts");
    // Never tried: not connected, not "waiting for Meta".
    assert.equal((await facebookStatus(WS)).status, "disconnected");
    // A login came back without the permissions while approval is not confirmed.
    tables.integration_connections.push({ id: "c1", workspace_id: WS, provider: "facebook", status: "awaiting_meta", metadata: { missing: ["pages_manage_posts"] } });
    assert.equal((await facebookStatus(WS)).status, "awaiting_meta");
    // Approval confirmed: the same situation means the person did not grant everything.
    process.env.META_FACEBOOK_PAGES_APPROVED = "1";
    const st = await facebookStatus(WS);
    assert.equal(st.status, "missing_permissions");
    assert.deepEqual(st.missing, ["pages_manage_posts"]);
    // Connected, but the access ran out.
    tables.integration_connections[0] = { id: "c1", workspace_id: WS, provider: "facebook", status: "connected", provider_account_id: "123", display_name: "Bakkerij", metadata: {}, expires_at: "2020-01-01T00:00:00Z" };
    assert.equal((await facebookStatus(WS)).status, "expired");
    tables.integration_connections[0].expires_at = null;
    const ok = await facebookStatus(WS);
    assert.equal(ok.status, "connected");
    assert.equal(ok.page.name, "Bakkerij");
  } finally {
    process.env = env;
  }
});

test("formats: Post or Story per platform, any combination, checked per platform", () => {
  const p = { ...base, media: [photo, photo], platforms: ["instagram", "facebook"], formats: { instagram: "Story", facebook: "Post" } };
  assert.equal(formatFor(p, "instagram"), "Story");
  assert.equal(formatFor(p, "facebook"), "Post");
  assert.equal(forPlatform(p, "instagram").contentType, "Story");
  assert.equal(formatFor({ contentType: "Post" }, "facebook"), "Post", "without formats the content type counts");
  // Two photos: fine for the Facebook post, not for the Instagram story.
  const problems = socialProblems(p);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^Instagram: .*story/i);
  assert.deepEqual(socialProblems({ ...p, media: [photo] }), []);
  assert.ok(socialFieldsValid({ formats: { instagram: "Story", facebook: "Post" } }));
  assert.equal(socialFieldsValid({ formats: { instagram: "Reel" } }), false);
  assert.equal(socialFieldsValid({ formats: { tiktok: "Post" } }), false);
});
