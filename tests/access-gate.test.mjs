import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";
import { accessState, endOfDay, lastDay, MISSED_EMAIL, MISSED_POST } from "../src/lib/access-state.ts";

// Niemand gebruikt Mafix zonder toegang van de beheerder. Eén regel voor de
// app, de AI, de planner en alles wat van buiten binnenkomt. De controles in de
// database zelf staan in supabase/tests/owner_access_selftest.sql.

const origin = "https://mafix.test";
const W = "11111111-1111-4111-8111-111111111111";
const ADMIN_W = "22222222-2222-4222-8222-222222222222";
const COLLEAGUE = "33333333-3333-4333-8333-333333333333";
const COLLEAGUE_W = "44444444-4444-4444-8444-444444444444";
const TEXT = "Je aanvraag is ontvangen. Je krijgt toegang zodra we die hebben goedgekeurd.";
const HOUR = 3600_000;
const local = (ms) => new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Amsterdam" }).replace(" ", "T").slice(0, 16);

function setup(t, { workspace = {}, tables = {}, doc = {} } = {}) {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "error", () => {});
  Object.assign(tables, {
    workspaces: [
      { id: W, name: "Pizzeria Test", deleted_at: null, access_status: "pending", access_until: null, access_from: null, ...workspace },
      { id: ADMIN_W, name: "Mafix", deleted_at: null, access_status: "approved" },
      { id: COLLEAGUE_W, name: "Collega", deleted_at: null, access_status: "pending" },
    ],
    workspace_members: [
      { workspace_id: W, user_id: "klant", role: "OWNER", access_status: "approved", created_at: "1" },
      { workspace_id: ADMIN_W, user_id: "beheerder", role: "OWNER", access_status: "approved", created_at: "1" },
      { workspace_id: COLLEAGUE_W, user_id: COLLEAGUE, role: "OWNER", access_status: "approved", created_at: "1" },
    ],
    platform_admins: [{ user_id: "beheerder" }],
    business_profiles: [{ workspace_id: W, version: 1, data: { profile: { name: "Pizzeria" }, posts: [], ...doc } }],
    account_application_events: [],
    audit_logs: [],
  });
  for (const k of ["account_applications", "subscriptions", "ai_usage", "automation_runs", "automation_permissions", "notifications", "notification_preferences"]) tables[k] ??= [];
  const users = [
    { id: "klant", email: "Sanne@Pizzeria.test", email_confirmed_at: "2026-01-01" },
    { id: "beheerder", email: "beheer@mafix.test", email_confirmed_at: "2026-01-01" },
    { id: COLLEAGUE, email: "collega@pizzeria.test", email_confirmed_at: "2026-01-01" },
  ];
  let current = "klant";
  const db = memoryDb(tables, { uuid: true });
  db.auth = {
    getUser: async () => ({ data: { user: users.find((u) => u.id === current) || null }, error: null }),
    admin: { listUsers: async () => ({ data: { users }, error: null }), getUserById: async (id) => ({ data: { user: users.find((u) => u.id === id) || null }, error: null }) },
  };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined, set: () => {} }) },
  });
  const call = async (user, file, method, body, params) => {
    current = user;
    const r = await load(file)[method](new Request(origin, { method, headers: { origin, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), params);
    return { status: r.status, body: await r.json() };
  };
  const admin = "src/app/api/admin/workspaces/route.ts";
  return {
    tables, load, users, call, db,
    ws: tables.workspaces[0],
    app: (user = "klant") => call(user, "src/app/api/plan/route.ts", "GET"),
    set: (body, user = "beheerder", id = W) => call(user, admin, "PATCH", { id, ...body }),
    apply: (extra = {}) => call(null, "src/app/api/applications/route.ts", "POST", { kind: "application", name: "Sanne", email: "sanne@pizzeria.test", company: "Pizzeria Test", plan: "growth", consent: true, ...extra }),
  };
}
const doc = (env) => env.tables.business_profiles[0].data;

test("toegangsregel: alleen goedgekeurd en niet verlopen is open; de einddag telt helemaal mee", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(accessState({}, now), "pending");
  assert.equal(accessState({ access_status: "iets anders" }, now), "pending");
  assert.equal(accessState({ access_status: "approved" }, now), "active");
  assert.equal(accessState({ access_status: "approved", access_until: "2026-12-22T12:00:00Z" }, now), "expired");
  assert.equal(endOfDay("2026-12-31"), "2026-12-31T23:00:00.000Z");
  assert.equal(endOfDay("2027-07-01"), "2027-07-01T22:00:00.000Z", "zomertijd");
  assert.equal(lastDay(endOfDay("2027-03-28")), "2027-03-28", "dag van de klokwissel");
});

test("nieuw account: wacht, ziet alleen de afgesproken zin en kan zelf niets starten", async (t) => {
  const env = setup(t);
  assert.deepEqual(await env.app(), { status: 403, body: { error: TEXT, access: "none" } });
  await env.apply();
  assert.equal((await env.app()).status, 403, "een aanvraag geeft geen toegang");
  assert.equal((await env.call("klant", "src/app/api/billing/route.ts", "POST", { action: "trial", plan: "growth" })).status, 403);
  assert.equal(env.tables.subscriptions.length, 0);
  for (const file of ["workspace", "profile", "dashboard/preferences", "workspaces", "team", "billing"]) {
    const method = file === "profile" ? "PUT" : "GET";
    const r = await env.call("klant", `src/app/api/${file}/route.ts`, method, method === "PUT" ? { firstName: "A", lastName: "B", phone: "", photo: "" } : undefined);
    if (file === "workspaces") assert.deepEqual(r.body, { workspaces: [] });
    else assert.equal(r.status, 403, file);
  }
});

test("alleen de beheerder met een bevestigd e-mailadres kan toegang wijzigen", async (t) => {
  const env = setup(t);
  for (const body of [{ status: "approved" }, { member: { userId: COLLEAGUE, status: "approved" } }]) {
    assert.equal((await env.set(body, "klant")).status, 403);
    assert.equal((await env.set(body, null)).status, 401);
  }
  env.users[1].email_confirmed_at = undefined;
  assert.equal((await env.set({ status: "approved" })).status, 403, "niet bevestigd");
  assert.equal(env.ws.access_status, "pending");
  // Ook als de app het mis zou hebben, weigert de database.
  const { setWorkspaceAccess } = env.load("src/lib/server/workspace-access.ts");
  await assert.rejects(setWorkspaceAccess(env.db, W, "approved", null), (e) => e.status === 403);
});

test("beheer: geven, einddatum, weigeren, intrekken en verlopen", async (t) => {
  const env = setup(t);
  assert.equal((await env.set({ status: "approved", lastDay: "2099-01-31" })).status, 200);
  assert.equal(env.ws.access_until, "2099-01-31T23:00:00.000Z");
  assert.equal((await env.app()).status, 200);
  const list = (await env.call("beheerder", "src/app/api/admin/workspaces/route.ts", "GET")).body.workspaces.find((w) => w.id === W);
  assert.deepEqual([list.state, list.lastDay], ["active", "2099-01-31"]);
  const from = env.ws.access_from;
  assert.equal((await env.set({ status: "approved", lastDay: null })).status, 200);
  assert.deepEqual([env.ws.access_until, env.ws.access_from], [null, from], "einddatum wijzigen is geen nieuwe start");
  assert.equal((await env.set({ status: "approved", lastDay: "2020-01-01" })).status, 400);
  assert.equal((await env.set({ status: "approved", lastDay: "2099-02-31" })).status, 400);
  assert.equal((await env.set({ status: "suspended" })).status, 200);
  assert.equal((await env.app()).status, 403);
  assert.equal((await env.set({ status: "rejected" })).status, 200);
  assert.equal((await env.app()).body.error, TEXT);
  Object.assign(env.ws, { access_status: "approved", access_until: new Date(Date.now() - 1000).toISOString() });
  assert.equal((await env.app()).status, 403, "verlopen");
  assert.equal(env.tables.business_profiles.length, 1, "geen gegevens verwijderd");
});

test("de beheerder kan zichzelf nooit buitensluiten", async (t) => {
  const env = setup(t);
  assert.equal((await env.set({ status: "suspended" }, "beheerder", ADMIN_W)).status, 409);
  assert.equal((await env.set({ status: "approved", lastDay: "2099-01-01" }, "beheerder", ADMIN_W)).status, 409);
  env.tables.workspaces[1].access_status = "suspended";
  assert.equal((await env.app("beheerder")).status, 200, "ook niet als de rij toch verkeerd staat");
});

test("een uitgenodigde collega wacht ook op de beheerder", async (t) => {
  const env = setup(t, { workspace: { access_status: "approved" } });
  // Zoals accept_invitation het lid toevoegt (guard_member_access: wachtend).
  env.tables.workspace_members.push({ workspace_id: W, user_id: COLLEAGUE, role: "ADMIN", access_status: "pending", created_at: "2" });
  assert.equal((await env.app(COLLEAGUE)).body.error, TEXT);
  assert.equal((await env.call(COLLEAGUE, "src/app/api/workspaces/route.ts", "POST", { workspaceId: W })).status, 403);
  assert.equal((await env.set({ member: { userId: COLLEAGUE, status: "approved" } })).status, 200);
  assert.equal((await env.app(COLLEAGUE)).status, 200);
  assert.equal((await env.set({ member: { userId: COLLEAGUE, status: "suspended" } })).status, 200);
  assert.equal((await env.app(COLLEAGUE)).status, 403);
  assert.equal((await env.app()).status, 200, "de eigenaar houdt toegang");
});

test("een aanvraag met het adres van een bestaande klant verandert niets aan diens toegang", async (t) => {
  for (const kind of ["application", "demo"]) {
    const env = setup(t, { workspace: { access_status: "approved", access_until: "2099-01-01T00:00:00.000Z" } });
    const before = structuredClone(env.ws);
    await env.apply({ kind });
    const { id } = env.tables.account_applications[0];
    const act = (action) => env.call("beheerder", "src/app/api/admin/applications/route.ts", "PATCH", { id, action });
    for (const action of ["complete_demo", "reject", "reopen"]) assert.equal((await act(action)).status, 200, action);
    for (const action of ["activate", "suspend"]) assert.equal((await act(action)).status, 400, action);
    assert.deepEqual(env.ws, before);
    assert.equal((await env.app()).status, 200);
  }
});

test("ingetrokken of verlopen: geen AI, ook niet vanaf de achtergrond", async (t) => {
  for (const workspace of [{ access_status: "suspended" }, { access_status: "approved", access_until: "2020-01-01T00:00:00Z" }]) {
    const env = setup(t, { workspace });
    let called = 0;
    await assert.rejects(env.load("src/lib/server/ai-usage.ts").metered({ workspaceId: W, user: { id: "klant" } }, "review_reply", async () => ++called), (e) => e.status === 403);
    assert.deepEqual([called, env.tables.ai_usage.length], [0, 0]);
  }
});

const planned = (now) => ({
  posts: [
    { id: "gemist", status: "scheduled", date: local(now - HOUR), caption: "a", createdAt: "1" },
    { id: "later", status: "scheduled", date: local(now + 48 * HOUR), caption: "b", createdAt: "1" },
    { id: "concept", status: "draft", date: local(now - HOUR), caption: "c", createdAt: "1" },
  ],
  email: { settings: {}, campaigns: [{ id: "mail", status: "scheduled", date: local(now - HOUR), subject: "s", body: "b", reason: "" }, { id: "mail2", status: "scheduled", date: local(now + 48 * HOUR), subject: "s", body: "b", reason: "" }] },
});
const perms = ["instagram_publish_scheduled", "email_send_scheduled"].map((workflow) => ({ workspace_id: W, workflow, enabled: true, updated_by: "klant" }));

test("zonder toegang verstuurt de planner niets; na nieuwe toegang zijn gemiste posts en e-mails Gemist", async (t) => {
  const now = Date.now();
  const env = setup(t, { workspace: { access_status: "suspended" }, doc: planned(now), tables: { automation_permissions: perms } });
  const { runScheduled } = env.load("src/lib/server/automation.ts");
  assert.deepEqual(await runScheduled(now), { processed: 0 });
  assert.equal(env.tables.automation_runs.length, 0);
  assert.equal((await env.set({ status: "approved" })).status, 200);
  const status = () => [...doc(env).posts, ...doc(env).email.campaigns].map((i) => [i.id, i.status]);
  const expected = [["gemist", "failed"], ["later", "scheduled"], ["concept", "draft"], ["mail", "blocked"], ["mail2", "scheduled"]];
  assert.deepEqual(status(), expected);
  assert.equal(doc(env).posts[0].failureReason, MISSED_POST);
  assert.equal(doc(env).email.campaigns[0].reason, MISSED_EMAIL);
  assert.deepEqual(await runScheduled(Date.now()), { processed: 0 }, "binnen zes uur: toch niet alsnog");
  assert.deepEqual(status(), expected);
});

test("ook als markeren bij het geven van toegang mislukte, gaat er niets alsnog uit", async (t) => {
  const now = Date.now();
  const env = setup(t, { workspace: { access_status: "approved", access_from: new Date(now - 60_000).toISOString() }, doc: planned(now), tables: { automation_permissions: perms } });
  assert.deepEqual(await env.load("src/lib/server/automation.ts").runScheduled(now), { processed: 0 });
  assert.equal(doc(env).posts[0].status, "failed");
  assert.equal(doc(env).email.campaigns[0].status, "blocked");
});

test("met toegang pakt de planner een post die nu aan de beurt is gewoon op", async (t) => {
  const now = Date.now();
  const env = setup(t, { workspace: { access_status: "approved", access_from: new Date(now - 5 * HOUR).toISOString() }, doc: planned(now), tables: { automation_permissions: perms } });
  assert.deepEqual(await env.load("src/lib/server/automation.ts").runScheduled(now), { processed: 2 });
  assert.deepEqual(env.tables.automation_runs.map((r) => r.item_id).sort(), ["gemist", "mail"]);
});

test("publiceren en versturen weigeren zelf ook zonder toegang", async (t) => {
  const env = setup(t, { workspace: { access_status: "suspended" }, doc: planned(Date.now()) });
  await assert.rejects(env.load("src/lib/server/instagram-publish.ts").publishPost({ workspaceId: W, userId: null, trigger: "automation" }, "later"), (e) => e.status === 403);
  Object.assign(process.env, { EMAIL_API_KEY: "re_test_fixture", EMAIL_MARKETING_FROM: "x@mafix.test", EMAIL_MARKETING_ENABLED: "1" });
  try {
    const mail = env.load("src/lib/server/email-campaigns.ts");
    assert.equal(mail.sendingCapability().ready, true);
    await assert.rejects(mail.sendCampaign({ workspaceId: W, userId: null, trigger: "automation" }, "mail2"), (e) => e.status === 403);
  } finally {
    for (const k of ["EMAIL_API_KEY", "EMAIL_MARKETING_FROM", "EMAIL_MARKETING_ENABLED"]) delete process.env[k];
  }
});

test("andere achtergrondtaken slaan klanten zonder toegang over, zonder anderen op te houden", async (t) => {
  const env = setup(t, { workspace: { access_status: "suspended" }, tables: { seo_sites: [W, ADMIN_W].map((w, i) => ({ id: "s" + i, workspace_id: w, schedule: "weekly", verified_at: "x", next_scan_at: "2020-01-0" + (i + 1) })) } });
  assert.deepEqual((await env.load("src/lib/server/seo.ts").dueSites(1)).map((s) => s.workspace_id), [ADMIN_W]);
  await env.load("src/lib/server/notify.ts").notify({ workspaceId: W, event: "new_review", title: "x", body: "y" });
  assert.equal(env.tables.notifications.length, 0);
  await env.load("src/lib/server/notify.ts").notify({ workspaceId: ADMIN_W, event: "new_review", title: "x", body: "y" });
  assert.equal(env.tables.notifications.length, 1);
});

test("aanmeldformulier van een klant zonder toegang neemt niets meer aan", async (t) => {
  const key = "k".repeat(32);
  const env = setup(t, { workspace: { access_status: "suspended" }, tables: { newsletter_forms: [{ id: "f", workspace_id: W, public_key: key, active: true, allowed_origins: [] }] } });
  const { formByKey } = env.load("src/lib/server/newsletter.ts");
  assert.equal(await formByKey(key), null);
  env.ws.access_status = "approved";
  assert.equal((await formByKey(key)).id, "f");
});

test("lukt de toegangscontrole niet, dan is niets open", async (t) => {
  const env = setup(t, { workspace: { access_status: "approved" } });
  const from = env.db.from;
  // De app vraagt lidmaatschap en werkruimte in één keer; de databasefout is dezelfde.
  const failed = { eq: () => ({ order: async () => ({ data: null, error: { code: "42703" } }) }) };
  env.db.from = (table) => (table === "workspace_members" ? { select: () => failed } : table === "workspaces" ? { select: () => ({ in: () => ({ is: async () => ({ data: null, error: { code: "42703" } }) }) }) } : from(table));
  assert.equal(await env.load("src/lib/server/workspace-access.ts").hasAccess(W), false);
  assert.equal((await env.app()).status, 503);
});
