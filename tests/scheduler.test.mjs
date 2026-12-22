import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";
import { emailMissed } from "../src/lib/access-state.ts";

// De planner voor ingeplande posts en e-mails: niemand houdt een ander op,
// een mislukte poging wordt beperkt herhaald en de klant ziet de oorzaak.
// Er gaat nooit iets echt uit: publiceren en versturen zijn nagebootst.

const MIN = 60_000, HOUR = 60 * MIN;
const NOW = Date.parse("2026-12-22T12:00:00Z");
const local = (ms) => new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Amsterdam" }).replace(" ", "T").slice(0, 16);
const post = (id, ms = NOW - MIN) => ({ id, status: "scheduled", date: local(ms), caption: id, createdAt: "1" });
const mail = (id, ms = NOW - MIN) => ({ id, status: "scheduled", date: local(ms), subject: "s", body: "b", reason: "" });

function setup(t, customers) {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "error", () => {});
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const tables = { workspaces: [], workspace_members: [], business_profiles: [], automation_permissions: [], automation_runs: [], notifications: [], notification_preferences: [] };
  for (const [id, c] of Object.entries(customers)) {
    tables.workspaces.push({ id, deleted_at: null, access_status: "approved" });
    tables.workspace_members.push({ workspace_id: id, user_id: "u-" + id, role: "OWNER", access_status: "approved" });
    if (!c.broken) tables.business_profiles.push({ workspace_id: id, version: 1, data: { posts: c.posts || [], email: { campaigns: c.mails || [] } } });
    for (const workflow of c.workflows || ["instagram_publish_scheduled", "email_send_scheduled"]) tables.automation_permissions.push({ workspace_id: id, workflow, enabled: true, updated_by: "u-" + id });
  }
  const db = memoryDb(tables, { uuid: true });
  db.auth = { admin: { getUserById: async () => ({ data: { user: null } }) } };
  const from = db.from;
  db.from = (table) => {
    const q = from(table);
    if (table !== "business_profiles") return q;
    const select = q.select.bind(q);
    q.select = (...a) => { const s = select(...a); const eq = s.eq.bind(s); s.eq = (k, v) => (customers[v]?.broken ? { maybeSingle: async () => ({ data: null, error: { code: "X" } }), single: async () => ({ data: null, error: { code: "X" } }) } : eq(k, v)); return s; };
    return q;
  };
  const tried = [];
  const behaviour = { post: null, mail: null };
  const set = (ws, id, status) => { const d = tables.business_profiles.find((b) => b.workspace_id === ws).data; for (const i of [...d.posts, ...d.email.campaigns]) if (i.id === id) i.status = status; };
  const real = (f) => path.resolve(f);
  const load = serverLoader({
    [real("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => "https://mafix.test" },
    [real("src/lib/server/instagram-publish.ts")]: { publishCapability: async () => ({ ready: true }), publishPost: async (o, id) => { tried.push(id); const r = await behaviour.post?.(o, id); if (r) return r; set(o.workspaceId, id, "published"); return { status: "published", repeated: false, results: {} }; } },
    [real("src/lib/server/email-campaigns.ts")]: { sendingCapability: () => ({ ready: true }), sendCampaign: async (o, id) => { tried.push(id); const r = await behaviour.mail?.(o, id); if (r) return r; set(o.workspaceId, id, "sent"); return { status: "sent", sent: 3, recipients: 3, repeated: false }; } },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  const auto = load("src/lib/server/automation.ts");
  return {
    tables, tried, behaviour, load, auto,
    at: async (ms, ...rest) => { t.mock.timers.setTime(ms); return auto.runScheduled(ms, ...rest); },
    item: (ws, id) => { const d = tables.business_profiles.find((b) => b.workspace_id === ws).data; return [...d.posts, ...d.email.campaigns].find((i) => i.id === id); },
  };
}

test("een drukke klant houdt een andere klant niet op; posts gaan vóór e-mails", async (t) => {
  const e = setup(t, { a: { posts: Array.from({ length: 8 }, (_, i) => post("a" + i)), mails: [mail("am")] }, b: { posts: [post("b1")], mails: [mail("bm")] } });
  assert.deepEqual(await e.at(NOW), { processed: 8 }, "5 + 1 posts en 2 e-mails");
  assert.ok(e.tried.includes("b1") && e.tried.includes("bm"));
  assert.ok(e.tried.indexOf("b1") < e.tried.indexOf("am"));
  await e.at(NOW + 5 * MIN);
  assert.equal(e.tried.length, 11);
  assert.equal(new Set(e.tried).size, 11, "alles precies één keer");
});

test("een klant met onleesbare gegevens stopt de rest niet", async (t) => {
  const e = setup(t, { stuk: { broken: true }, goed: { posts: [post("p")] } });
  assert.deepEqual(await e.at(NOW), { processed: 1, failed: 2 });
  assert.equal(e.item("goed", "p").status, "published");
});

test("mislukt: na 15 en 60 minuten opnieuw, daarna Gemist met de oorzaak en één melding", async (t) => {
  const e = setup(t, { a: { posts: [post("p")] } });
  const { HttpError } = e.load("src/lib/server/access.ts");
  e.behaviour.post = () => { throw new HttpError(409, "Koppel Instagram opnieuw."); };
  for (let m = 0; m <= 180; m += 5) await e.at(NOW + m * MIN);
  assert.equal(e.tried.length, 3);
  assert.equal(e.item("a", "p").status, "failed");
  assert.equal(e.item("a", "p").failureReason, "Gemist: Koppel Instagram opnieuw.");
  assert.equal(e.tables.notifications.length, 1);
  assert.equal(e.tables.automation_runs.length, 3);
});

test("tijdelijke storing: de volgende poging lukt gewoon, zonder melding", async (t) => {
  const e = setup(t, { a: { mails: [mail("m")] } });
  e.behaviour.mail = () => { if (e.tried.length === 1) throw new Error("netwerk"); };
  await e.at(NOW); await e.at(NOW + 5 * MIN);
  assert.equal(e.tried.length, 1);
  await e.at(NOW + 15 * MIN);
  assert.equal(e.item("a", "m").status, "sent");
  assert.equal(e.tables.notifications.length, 0);
});

test("onduidelijk of het al online staat of verstuurd is: nooit zelf opnieuw, wel meteen zichtbaar", async (t) => {
  const e = setup(t, { a: { posts: [post("p")], mails: [mail("m")] } });
  const { CheckFirstError } = e.load("src/lib/server/attempt.ts");
  e.behaviour.post = () => { throw new CheckFirstError("Controleer op Instagram of de post er al staat."); };
  e.behaviour.mail = () => ({ status: "partial", sent: 0, recipients: 9, repeated: false });
  await e.at(NOW); await e.at(NOW + HOUR);
  assert.deepEqual(e.tried, ["p", "m"]);
  assert.match(e.item("a", "p").failureReason, /^Gemist: Controleer op Instagram/);
  assert.match(e.item("a", "m").reason, /^Gemist: .*verzendlogboek/);
});

test("een andere ronde is al bezig: geen mislukte poging", async (t) => {
  const e = setup(t, { a: { posts: [post("p")] } });
  const { BusyError } = e.load("src/lib/server/attempt.ts");
  e.behaviour.post = () => { throw new BusyError("Deze post wordt al gepubliceerd."); };
  assert.deepEqual(await e.at(NOW), { processed: 0 });
  assert.equal(e.tables.automation_runs.length, 0);
  assert.equal(e.item("a", "p").status, "scheduled");
});

test("nieuwe posts gaan vóór posts die eerder mislukten; opnieuw inplannen begint opnieuw", async (t) => {
  const e = setup(t, { a: { posts: [post("oud", NOW - 2 * MIN), post("nieuw", NOW + 15 * MIN)] } });
  e.behaviour.post = (_o, id) => { if (id === "oud") throw new Error("x"); };
  await e.at(NOW);
  await e.at(NOW + 16 * MIN, 1);
  assert.deepEqual(e.tried, ["oud", "nieuw"]);
  e.item("a", "oud").date = local(NOW + 20 * MIN);
  e.behaviour.post = null;
  await e.at(NOW + 20 * MIN);
  assert.equal(e.item("a", "oud").status, "published", "de mislukking van het vorige moment telt niet mee");
});

test("meer dan zes uur te laat: posts én e-mails worden Gemist, met één melding", async (t) => {
  const e = setup(t, { a: { posts: [post("p", NOW - 7 * HOUR)], mails: [mail("m", NOW - 7 * HOUR), mail("straks", NOW + HOUR)] } });
  await e.at(NOW); await e.at(NOW + 5 * MIN);
  assert.deepEqual(e.tried, []);
  assert.deepEqual([e.item("a", "p").status, e.item("a", "m").status, e.item("a", "straks").status], ["failed", "blocked", "scheduled"]);
  assert.equal(e.tables.notifications.length, 1);
  assert.match(e.tables.notifications[0].title, /2 ingeplande berichten gemist/);
});

test("te weinig tijd: de ronde stopt en een volgende ronde begint bij een andere klant", async (t) => {
  const e = setup(t, { a: { posts: [post("a")], workflows: ["instagram_publish_scheduled"] }, b: { posts: [post("b")], workflows: ["instagram_publish_scheduled"] } });
  e.behaviour.post = (_o, id) => { t.mock.timers.setTime(Date.now() + 10 * MIN); e.last = id; };
  await e.at(NOW);
  assert.equal(e.tried.length, 1);
  await e.at(NOW + 5 * MIN);
  assert.deepEqual([...e.tried].sort(), ["a", "b"]);
});

test("e-mail die nooit is verstuurd heet niet langer Ingepland", () => {
  assert.equal(emailMissed(mail("m", NOW - HOUR), NOW), true);
  assert.equal(emailMissed(mail("m", NOW - 5 * MIN), NOW), false);
  assert.equal(emailMissed({ ...mail("m", NOW - HOUR), status: "sent" }, NOW), false);
});
