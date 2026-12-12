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
  assert.deepEqual(qc.STUDIO_TABS.map((t) => t.label), ["Snel maken", "Alles in één keer", "Ideeën", "Video Studio", "Alle content", "Notities"]);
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
  assert.deepEqual(d.DEFAULT_LAYOUT.order, ["agent", "overview", "todos", "channels", "planning"]);
  let l = d.toggleBlock(d.DEFAULT_LAYOUT, "agent");
  assert.deepEqual(d.visibleBlocks(l), ["overview", "todos", "channels", "planning"]);
  l = d.moveBlock(l, "planning", -1);
  assert.deepEqual(l.order.slice(-2), ["planning", "channels"]);
  assert.equal(d.moveBlock(l, "agent", -1), l, "the first block cannot move up");
  assert.ok(!d.isDefaultLayout(l));
  assert.ok(d.isDefaultLayout(d.toggleBlock(d.toggleBlock(d.DEFAULT_LAYOUT, "todos"), "todos")));
  assert.deepEqual(d.normalizeLayout({ order: ["planning", "oud", "planning"], hidden: ["x", "todos"] }), { order: ["planning", "agent", "overview", "todos", "channels"], hidden: ["todos"] });
  assert.deepEqual(d.normalizeLayout("kapot"), d.DEFAULT_LAYOUT);
  const page = fs.readFileSync("src/app/(app)/dashboard/page.tsx", "utf8");
  assert.doesNotMatch(page, /function Block\(/, "no component defined inside render (blocks keep their state)");
  const hook = fs.readFileSync("src/components/dashboard/customize.tsx", "utf8");
  assert.match(hook, /try \{\s*const raw = localStorage\.getItem/);
});
