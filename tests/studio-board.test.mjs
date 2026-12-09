import test from "node:test";
import assert from "node:assert/strict";
import { serverLoader } from "./helpers/server-loader.mjs";

// Content Studio redesign: ideas board, notes, holidays and season, the
// "Alle content" filters, the Facebook part of a campaign and the rename of
// marketing copy to "Extra teksten".

const load = serverLoader({});
const board = load("src/lib/studio-board.ts");
const studio = load("src/lib/studio.ts");
const camp = load("src/lib/campaigns.ts");
const iso = "2026-12-09T10:00:00.000Z";

test("easter and Dutch holidays are computed per year", () => {
  const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
  assert.equal(ymd(board.easter(2026)), "2026-4-5");
  assert.equal(ymd(board.easter(2027)), "2027-3-28");
  const y = Object.fromEntries(board.occasionsOf(2026).map((o) => [o.name, o.date]));
  assert.equal(y.Koningsdag, "2026-04-27");
  assert.equal(y.Moederdag, "2026-05-10");
  assert.equal(y.Vaderdag, "2026-06-21");
  assert.equal(y["Black Friday"], "2026-11-27");
  assert.equal(y.Hemelvaart, "2026-05-14");
  // Koningsdag moves to the 26th when the 27th is a Sunday (2025).
  assert.equal(board.occasionsOf(2025).find((o) => o.name === "Koningsdag").date, "2025-04-26");
});

test("upcoming moments cross the year boundary and the season follows the month", () => {
  const list = board.upcomingOccasions(new Date(2026, 11, 9), 60).map((o) => o.name);
  assert.deepEqual(list.slice(0, 3), ["Kerst", "Oudejaarsavond", "Nieuwjaar"]);
  assert.ok(!list.includes("Sinterklaas"), "past moments are skipped");
  assert.equal(board.seasonOf(new Date(2026, 11, 9)), "Winter");
  assert.equal(board.seasonOf(new Date(2026, 3, 1)), "Lente");
  assert.equal(board.seasonOf(new Date(2026, 6, 1)), "Zomer");
  assert.equal(board.seasonOf(new Date(2026, 9, 1)), "Herfst");
});

test("rule ideas (test mode) use the moments and a product, skip existing titles and invent no offers", () => {
  const ideas = board.ruleIdeas({ productList: [{ name: "kerstbrood" }] }, new Date(2026, 11, 9));
  assert.ok(ideas.length >= 3);
  assert.ok(ideas.every((i) => i.source === "mavix" && i.title.length <= 160));
  assert.ok(ideas.some((i) => i.occasion === "Kerst" && i.title.includes("kerstbrood")));
  assert.ok(!ideas.some((i) => /%|€|korting/i.test(i.title)), "no invented discounts or prices");
  const again = board.ruleIdeas({ productList: [{ name: "kerstbrood" }] }, new Date(2026, 11, 9), ideas);
  assert.equal(again.length, 0, "nothing twice");
  assert.ok(ideas.every((i) => board.ideaValid({ ...i, id: "x", createdAt: iso, updatedAt: iso })));
});

test("idea and note validation", () => {
  const idea = { id: "i1", title: "Idee", source: "own", createdAt: iso, updatedAt: iso };
  assert.ok(board.ideaValid(idea));
  assert.ok(board.ideaValid({ ...idea, channel: "facebook", occasion: "Kerst", note: "x", usedAt: iso }));
  assert.ok(!board.ideaValid({ ...idea, title: "" }));
  assert.ok(!board.ideaValid({ ...idea, source: "ai" }));
  assert.ok(!board.ideaValid({ ...idea, channel: "tiktok" }));
  assert.ok(!board.ideaValid({ ...idea, note: "x".repeat(1001) }));
  assert.ok(board.ideasValid(undefined));
  assert.ok(!board.ideasValid(Array(301).fill(idea)));
  const note = { id: "n1", title: "", body: "tekst", pinned: false, createdAt: iso, updatedAt: iso };
  assert.ok(board.noteValid(note));
  assert.ok(!board.noteValid({ ...note, pinned: "ja" }));
  assert.ok(!board.noteValid({ ...note, body: "x".repeat(10001) }));
  assert.ok(!board.notesValid({}));
});

test("notes: pinned first, then newest; search in title and text", () => {
  const n = (id, pinned, updatedAt, title = id, body = "") => ({ id, title, body, pinned, createdAt: updatedAt, updatedAt });
  const notes = [n("a", false, "2026-12-01"), n("b", true, "2026-11-01"), n("c", false, "2026-12-05", "Zomer", "terras open")];
  assert.deepEqual(board.sortNotes(notes).map((x) => x.id), ["b", "c", "a"]);
  assert.deepEqual(board.sortNotes(notes, "TERRAS").map((x) => x.id), ["c"]);
});

test("studioItems: kind per item, Facebook and story posts, awaiting approval for Mavix drafts", () => {
  const p = (id, extra = {}) => ({ id, caption: "c", hashtags: "", status: "draft", date: "", createdAt: iso, updatedAt: iso, variant: 0, ...extra });
  const items = studio.studioItems({
    posts: [p("ig"), p("fb", { platforms: ["facebook"] }), p("st", { contentType: "Story" }), p("auto", { source: "autopilot" }), p("ag", { campaignId: "c1" })],
    email: { campaigns: [{ id: "m", title: "Mail", subject: "s", preview: "", body: "b", status: "approved", date: "", createdAt: iso, updatedAt: iso }] },
    copies: [{ id: "t", title: "", kind: "flyer", prompt: "", body: "x", status: "draft", createdAt: iso, updatedAt: iso }],
    campaigns: [{ id: "c1", source: "agent" }],
  });
  const by = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.equal(by.ig.kind, "instagram");
  assert.equal(by.fb.kind, "facebook");
  assert.equal(by.st.kind, "story");
  assert.equal(by.m.kind, "email");
  assert.equal(by.t.kind, "copy");
  assert.equal(by.t.title, "Extra tekst");
  assert.equal(by.ig.status, "draft");
  assert.equal(by.auto.status, "review");
  assert.equal(by.auto.statusLabel, "Wacht op goedkeuring");
  assert.equal(by.ag.status, "review", "Mavix Agent campaign drafts wait for approval");
  assert.equal(studio.studioCounts(items).review, 2);
});

test("date filter on last change or planned moment", () => {
  const now = new Date(2026, 11, 9, 12);
  const item = (updatedAt, date = "") => ({ updatedAt, date });
  assert.ok(board.inRange(item("2026-12-05T10:00:00Z"), "7d", now));
  assert.ok(!board.inRange(item("2026-11-01T10:00:00Z"), "30d", now));
  assert.ok(board.inRange(item("2026-12-01T10:00:00Z"), "month", now));
  assert.ok(board.inRange(item("2026-01-01T10:00:00Z", "2026-12-20T10:00"), "upcoming", now));
  assert.ok(!board.inRange(item("2026-12-08T10:00:00Z", "2026-12-01T10:00"), "upcoming", now));
  assert.ok(!board.inRange(item("2026-12-08T10:00:00Z"), "upcoming", now));
  assert.ok(board.inRange(item(""), "all", now));
});

test("campaign: Facebook post as its own record, chosen moments win, copy renamed", () => {
  let n = 0;
  const draft = {
    title: "Kerst",
    goal: "Kerstmenu",
    instagram: { caption: "IG", hashtags: "#a", visual_brief: "Foto" },
    facebook: { caption: "FB tekst" },
    email: null,
    copy: { title: "Flyer", body: "x" },
    ctas: [],
    schedule: [{ channel: "instagram", day_offset: 1, time: "17:00" }],
  };
  const r = camp.buildCampaignRecords(draft, { source: "studio", profile: {}, now: new Date(2026, 11, 9, 12), id: () => "id" + n++, dates: { facebook: "2026-12-12T19:30", instagram: "" } });
  assert.deepEqual(r.facebook.platforms, ["facebook"]);
  assert.equal(r.facebook.caption, "FB tekst");
  assert.equal(r.facebook.status, "draft");
  assert.equal(r.facebook.campaignId, r.campaign.id);
  assert.equal(r.facebook.date, "2026-12-12T19:30");
  assert.equal(r.post.date, "", "an emptied moment stays empty");
  assert.ok(camp.campaignValid(r.campaign));
  assert.ok(r.campaign.schedule.some((s) => s.channel === "facebook"));
  const ws = camp.addCampaign({ posts: [{ id: "old" }] }, r);
  assert.deepEqual(ws.posts.map((p) => p.id), [r.post.id, r.facebook.id, "old"]);
  assert.ok(camp.campaignLinksValid(ws));
  assert.equal(camp.CAMPAIGN_CHANNELS.find((c) => c.id === "copy").label, "Extra teksten (advertentie, flyer, producttekst)");
  assert.equal(studio.COPY_HELP, "Teksten voor je website, een advertentie, een flyer of een productomschrijving.");
  assert.ok(!studio.CREATE_OPTIONS.some((o) => o.label === "Marketingtekst"));
});
