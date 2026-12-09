import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { postPlatforms, platformsLabel, facebookText, facebookProblems, socialProblems, socialFieldsValid, FACEBOOK_TEXT_LIMIT } from "../src/lib/social-platforms.ts";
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
