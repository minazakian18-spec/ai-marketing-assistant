import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { serverLoader } from "./helpers/server-loader.mjs";

// Content Studio v2: making content lives in Content Studio, Social media only
// shows results, and "Alles in één keer" makes posts and stories for both
// platforms plus a newsletter.

const nav = await import("../src/lib/workspace-navigation.ts");
const qc = await import("../src/lib/quick-create.ts");
const camp = serverLoader({})("src/lib/campaigns.ts");
const q = (s) => new URLSearchParams(s);

test("old Social links lead to their new place; the results page stays", () => {
  assert.equal(nav.socialRedirect(q("")), null);
  assert.equal(nav.socialRedirect(q("tab=overview")), null);
  assert.equal(nav.socialRedirect(q("tab=inbox")), "/inbox");
  assert.equal(nav.socialRedirect(q("tab=assist")), "/studio/maken");
  assert.equal(nav.socialRedirect(q("tab=assist&post=p1")), "/studio/maken?post=p1");
  assert.equal(nav.socialRedirect(q("post=p1")), "/studio/maken?post=p1");
  assert.equal(nav.socialRedirect(q("tab=assist&type=Post&date=2026-10-13&source=calendar")), "/studio/maken?type=Post&date=2026-10-13&source=calendar");
  assert.equal(nav.socialRedirect(q("tab=approvals")), "/studio?tab=alles&status=review");
  assert.equal(nav.socialRedirect(q("tab=autopilot")), "/studio");
});

test("Social media has no create button, editor or create tab left", () => {
  const ws = fs.readFileSync("src/components/instagram/workspace.tsx", "utf8");
  assert.doesNotMatch(ws, /CreateStudio|PostWizard|Nieuwe post|ApprovalQueue|WorkspaceNav/);
  assert.match(ws, /Resultaten van je social kanalen\./);
  const overview = fs.readFileSync("src/components/instagram/overview.tsx", "utf8");
  assert.equal((overview.match(/Wacht op goedkeuring/g) || []).length, 0, "the approval list is not shown twice");
  for (const f of ["src/lib/studio.ts", "src/lib/calendar-data.ts", "src/lib/dashboard-data.ts", "src/components/library/drafts.tsx"]) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /\/social\?(tab=assist|post=)/, f);
});

test("Content Studio tabs in working order; old ?tab=campagne still works", () => {
  assert.deepEqual(qc.STUDIO_TABS.map((t) => t.label), ["Snel maken", "Alles in één keer", "Ideeën", "Alle content", "Notities"]);
  assert.equal(qc.studioTab(null), "maken");
  assert.equal(qc.studioTab("campagne"), "in-een");
  assert.equal(qc.studioTab("alles"), "alles");
  assert.equal(qc.studioTab("video"), "maken", "Video Studio is its own page");
});

test("Snel maken: platform first, then type; each choice opens the right editor", () => {
  assert.deepEqual(qc.QUICK_PLATFORMS.filter((p) => p.id !== "copy").map((p) => [p.label, p.types.map((t) => t.label)]), [
    ["Instagram", ["Post", "Story"]],
    ["Facebook", ["Post", "Story"]],
    ["E-mail", ["Nieuwsbrief"]],
  ]);
  const o = { brief: "Nieuw menu", start: "ai" };
  assert.equal(qc.quickCreateHref("instagram", "post", o), "/studio/maken?brief=Nieuw+menu&start=ai&type=Post");
  assert.equal(qc.quickCreateHref("instagram", "story", o), "/studio/maken?brief=Nieuw+menu&start=ai&type=Story");
  assert.equal(qc.quickCreateHref("facebook", "story", o), "/studio/maken?brief=Nieuw+menu&start=ai&type=Story&platform=facebook");
  assert.equal(qc.quickCreateHref("email", "newsletter", o), "/email?tab=assist&brief=Nieuw+menu&start=ai");
  assert.equal(qc.quickCreateHref("copy", "text", { ...o, kind: "flyer" }), "/studio/tekst?brief=Nieuw+menu&start=ai&kind=flyer");
  assert.deepEqual(qc.quickPreset("story"), { platform: "instagram", type: "story" });
  assert.equal(qc.quickPreset("onbekend"), null);
});

test("Alles in één keer: stories for Instagram and Facebook become story drafts per platform", () => {
  assert.deepEqual(camp.aiChannels(["instagram", "instagram_story", "facebook_story", "email"]), ["instagram", "story", "email"]);
  assert.deepEqual(camp.partSchedule([{ channel: "story", day_offset: 2, time: "18:00" }, { channel: "email", day_offset: 1, time: "09:30" }], ["instagram_story", "facebook_story", "email"]), [
    { channel: "instagram_story", day_offset: 2, time: "18:00" },
    { channel: "facebook_story", day_offset: 2, time: "18:00" },
    { channel: "email", day_offset: 1, time: "09:30" },
  ]);
  let n = 0;
  const r = camp.buildCampaignRecords(
    { title: "Weekendmenu", goal: "Weekendmenu", instagram_story: { text: "Nieuw dit weekend", visual_brief: "Staande foto" }, facebook_story: { text: "Kom proeven", visual_brief: "" } },
    { source: "studio", profile: {}, id: () => "id" + n++, dates: { instagram_story: "2026-12-12T18:00" } },
  );
  assert.equal(r.instagramStory.contentType, "Story");
  assert.deepEqual(r.instagramStory.platforms, ["instagram"]);
  assert.equal(r.instagramStory.date, "2026-12-12T18:00");
  assert.equal(r.instagramStory.status, "draft", "nothing is scheduled or published");
  assert.deepEqual(r.facebookStory.platforms, ["facebook"]);
  const ws = camp.addCampaign({ posts: [] }, r);
  assert.equal(ws.posts.length, 2);
  assert.ok(ws.posts.every((p) => p.campaignId === r.campaign.id));
  assert.ok(camp.campaignValid(r.campaign));
  assert.ok(camp.campaignLinksValid(ws));
});

test("dashboard: blocks can be hidden and reordered; a stored layout is repaired, never breaks", async () => {
  const d = await import("../src/lib/dashboard-layout.ts");
  const ids = d.DASHBOARD_BLOCKS.map((b) => b.id);
  assert.deepEqual(d.DEFAULT_LAYOUT.order, ids);
  assert.equal(ids[0], "overview", "KPI row first");
  assert.deepEqual(d.DEFAULT_LAYOUT.hidden, ["agent"], "Vraag Mafix is optional and hidden by default");
  let l = d.toggleBlock(d.DEFAULT_LAYOUT, "todos");
  assert.ok(!d.visibleBlocks(l).includes("todos"));
  l = d.moveBlock(l, "planning", -1);
  assert.ok(l.order.indexOf("planning") < d.DEFAULT_LAYOUT.order.indexOf("planning"));
  assert.equal(d.moveBlock(l, "overview", -1), l, "the first block cannot move up");
  assert.ok(!d.isDefaultLayout(l));
  assert.ok(d.isDefaultLayout(d.toggleBlock(d.toggleBlock(d.DEFAULT_LAYOUT, "todos"), "todos")));
  const fixed = d.normalizeLayout({ order: ["planning", "oud", "planning"], hidden: ["x", "todos"] });
  assert.equal(fixed.order[0], "planning");
  assert.deepEqual([...fixed.order].sort(), [...ids].sort(), "unknown and duplicate ids dropped, missing ones appended");
  assert.deepEqual(fixed.hidden, ["todos"]);
  const sized = d.resizeBlock(d.DEFAULT_LAYOUT, "website", "l");
  assert.equal(d.sizeOf(sized, "website"), "l");
  assert.equal(d.sizeOf(d.resizeBlock(sized, "website", "xl"), "website"), "l", "invalid size ignored");
  assert.ok(!("sizes" in d.normalizeLayout(d.DEFAULT_LAYOUT)), "defaults are not stored");
  assert.deepEqual(d.kpisOf(d.DEFAULT_LAYOUT), d.DEFAULT_KPIS);
  assert.deepEqual(d.normalizeLayout("kapot"), d.DEFAULT_LAYOUT);
  const page = fs.readFileSync("src/app/(app)/dashboard/page.tsx", "utf8");
  assert.doesNotMatch(page, /function Block\(/, "no component defined inside render (blocks keep their state)");
  const hook = fs.readFileSync("src/components/dashboard/customize.tsx", "utf8");
  assert.match(hook, /try \{\s*const raw = localStorage\.getItem/);
});

test("Video Studio: a finished video is used in Content Studio as a concept (once), never shown as an image", () => {
  const studio = serverLoader({})("src/lib/studio.ts");
  const ref = "/api/library/media/11111111-2222-4333-8444-555555555555";
  const ws = { posts: [{ id: "v1", prompt: "Reel", caption: "", hashtags: "", status: "draft", date: "", createdAt: "2026-12-12T10:00:00Z", variant: 0, contentType: "Reel", source: "manual", media: [ref], videoMode: "Video Studio" }], email: { campaigns: [] }, copies: [], campaigns: [], profile: {} };
  const item = studio.studioItems(ws).find((i) => i.id === "v1");
  assert.equal(item.image, undefined);
  assert.equal(item.preview, "Video uit Video Studio");
  assert.equal(item.href, "/studio/maken?post=v1");
  const shared = fs.readFileSync("src/components/media/media-shared.tsx", "utf8");
  assert.match(shared, /In Content Studio/);
  assert.match(shared, /p\.videoMode === "Video Studio" && p\.media\?\.\[0\] === mediaRef\(job\.fileId!\)/, "no second concept for the same video");
  const editor = fs.readFileSync("src/components/studio/social-editor.tsx", "utf8");
  assert.match(editor, /<VideoConcept /);
  const concept = fs.readFileSync("src/components/studio/video-concept.tsx", "utf8");
  assert.match(concept, /Mafix plaatst video nog niet zelf/, "no false promise of publishing");
  assert.doesNotMatch(fs.readFileSync("src/components/media/video-studio.tsx", "utf8"), /text: "[^"]*binnenkort/i, "no 'coming soon' on a workflow tile");
});
