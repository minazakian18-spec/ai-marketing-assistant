import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toCalendarItems, matchesChannel, statusMeta } from "../src/lib/calendar-data.ts";

const post = (o = {}) => ({ id: "p1", prompt: "", caption: "Nieuw op de kaart", hashtags: "", status: "draft", date: "", createdAt: "2026-12-01T10:00:00Z", variant: 0, contentType: "Post", source: "manual", media: [], ...o });
const mail = (o = {}) => ({ id: "e1", title: "Kerstactie", subject: "Onze kerstactie", status: "draft", date: "", createdAt: "2026-12-01T10:00:00Z", variant: 0, kind: "Create Promotion", source: "manual", ...o });

test("calendar: own drafts are concepts, Mavix drafts wait for approval", () => {
  const items = toCalendarItems({
    posts: [post(), post({ id: "p2", source: "autopilot" }), post({ id: "p3", campaignId: "c1" }), post({ id: "p4", campaignId: "c2" })],
    email: { campaigns: [mail(), mail({ id: "e2", source: "autopilot" })] },
    campaigns: [{ id: "c1", source: "agent" }, { id: "c2", source: "manual" }],
  });
  const status = Object.fromEntries(items.map((i) => [i.id, i.status]));
  assert.deepEqual(status, { "post-p1": "draft", "post-p2": "review", "post-p3": "review", "post-p4": "draft", "email-e1": "draft", "email-e2": "review" });
  assert.equal(statusMeta("draft").label, "Concept");
  assert.equal(statusMeta("review").label, "Wacht op jouw goedkeuring");
});

test("calendar: approved, scheduled and sent keep their own status; e-mail opens in the wizard", () => {
  const items = toCalendarItems({
    posts: [post({ status: "approved", date: "2026-12-20T18:00" }), post({ id: "p2", status: "scheduled", date: "2026-12-21T18:00" })],
    email: { campaigns: [mail({ status: "sent", date: "2026-12-05T10:00", delivery: { id: "x" } })] },
  });
  assert.deepEqual(items.map((i) => i.status), ["approved", "scheduled", "published"]);
  assert.deepEqual(items.map((i) => [i.date, i.time]), [["2026-12-20", "18:00"], ["2026-12-21", "18:00"], ["2026-12-05", "10:00"]]);
  assert.equal(items[2].href, "/email?tab=assist&campaign=e1");
});

test("calendar: channel filter for Instagram, Facebook, e-mail and campaigns", () => {
  const items = toCalendarItems({
    posts: [post({ platforms: ["instagram"] }), post({ id: "p2", platforms: ["facebook"] }), post({ id: "p3", platforms: ["instagram", "facebook"] })],
    email: { campaigns: [mail(), mail({ id: "e2", kind: "Create Campaign" })] },
  });
  const ids = (f) => items.filter((i) => matchesChannel(i, f)).map((i) => i.id);
  assert.deepEqual(ids("Instagram"), ["post-p1", "post-p3"]);
  assert.deepEqual(ids("Facebook"), ["post-p2", "post-p3"]);
  assert.deepEqual(ids("E-mail"), ["email-e1", "email-e2"]);
  assert.deepEqual(ids("Campagnes"), ["email-e2"]);
  assert.equal(ids("all").length, 5);
});

test("calendar UI: month/week/day views, status legend, drag & drop and the shared PageLayout", () => {
  const page = fs.readFileSync("src/app/(app)/calendar/page.tsx", "utf8");
  const model = fs.readFileSync("src/components/calendar/model.ts", "utf8");
  assert.match(page, /<PageLayout/);
  for (const v of ['"month", "Maand"', '"week", "Week"', '"day", "Dag"']) assert.ok(page.includes(v), v);
  assert.match(page, /onDropUnplanned/);
  assert.match(page, /UnplannedTray/);
  // Every legend status has its own colour.
  for (const s of ["draft", "review", "approved", "scheduled"]) assert.match(model, new RegExp(`${s}: "#[0-9a-f]{6}"`));
  const colours = model.match(/STATUS_COLOR[^}]+}/)[0].match(/#[0-9a-f]{6}/g);
  assert.equal(new Set(colours.slice(0, 5)).size, 5);
  const grid = fs.readFileSync("src/components/calendar/month-grid.tsx", "utf8");
  assert.match(grid, /DRAG_UNPLANNED/);
  assert.match(grid, /aria-label=\{"Plannen op "/);
});
