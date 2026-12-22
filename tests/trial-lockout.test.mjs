import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";

// The application form is public: anyone can send it with someone else's
// e-mail address. That must never stop a customer who already has access,
// while an honest trial applicant still starts the trial month first.

const origin = "https://mafix.test";
const W = "11111111-1111-4111-8111-111111111111";
const DECIDED = "2026-10-12T10:00:00.000Z";

function setup(t, { workspace = {}, tables = {} } = {}) {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "error", () => {});
  Object.assign(tables, {
    workspaces: [{ id: W, name: "Pizzeria Test", deleted_at: null, access_status: "pending", access_changed_at: null, ...workspace }],
    workspace_members: [{ workspace_id: W, user_id: "klant", role: "OWNER", created_at: "1" }],
    platform_admins: [{ user_id: "beheerder" }],
    business_profiles: [{ workspace_id: W, data: {} }],
    audit_logs: [],
    account_application_events: [],
  });
  tables.account_applications ??= [];
  tables.subscriptions ??= [];
  const users = [{ id: "klant", email: "Sanne@Pizzeria.test" }, { id: "beheerder", email: "beheer@mafix.test" }];
  let current = "klant";
  const db = memoryDb(tables, { uuid: true });
  db.auth = {
    getUser: async () => ({ data: { user: users.find((u) => u.id === current) || null }, error: null }),
    admin: { listUsers: async () => ({ data: { users }, error: null }), getUserById: async (id) => ({ data: { user: users.find((u) => u.id === id) || null }, error: null }) },
  };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  const call = async (user, file, method, body) => {
    current = user;
    const route = load(file);
    const r = await route[method](new Request(origin, { method, headers: { origin, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }));
    return { status: r.status, body: await r.json() };
  };
  return {
    tables,
    // Anonymous visitor of the public form.
    apply: (extra = {}) => call(null, "src/app/api/applications/route.ts", "POST", { kind: "application", name: "Sanne", email: "sanne@pizzeria.test", company: "Pizzeria Test", plan: "growth", trialRequested: true, consent: true, ...extra }),
    app: () => call("klant", "src/app/api/plan/route.ts", "GET"),
    startTrial: () => call("klant", "src/app/api/billing/route.ts", "POST", { action: "trial", plan: "growth" }),
    setStatus: (status) => call("beheerder", "src/app/api/admin/workspaces/route.ts", "PATCH", { id: W, status }),
    act: (id, action) => call("beheerder", "src/app/api/admin/applications/route.ts", "PATCH", { id, action }),
  };
}
const process3 = async (env, id) => {
  for (const action of ["complete_demo", "approve", "waive_payment"]) assert.equal((await env.act(id, action)).status, 200, action);
};

test("een vreemde kan een bestaande klant niet buitensluiten met een proefaanvraag", async (t) => {
  const env = setup(t, { workspace: { access_status: "approved", access_changed_at: DECIDED } });
  assert.equal((await env.app()).status, 200);
  assert.equal((await env.apply()).status, 200, "de afzender merkt niets");
  assert.equal(env.tables.account_applications.length, 1);
  assert.equal((await env.app()).status, 200, "de klant houdt toegang");
});

test("ook niet via een oude, nog open aanvraag van de klant zelf", async (t) => {
  const env = setup(t, { workspace: { access_status: "approved", access_changed_at: DECIDED }, tables: { account_applications: [{ id: "a1", email: "sanne@pizzeria.test", status: "application_pending", payment_status: "not_started", message: "Hallo", created_at: "2026-10-01" }] } });
  await env.apply();
  assert.equal((await env.app()).status, 200);
});

test("ook niet als een beheerder de valse aanvraag activeert, of de klant pauzeert en weer toelaat", async (t) => {
  const env = setup(t, { workspace: { access_status: "approved", access_changed_at: DECIDED } });
  await env.apply();
  const id = env.tables.account_applications[0].id;
  assert.equal((await env.setStatus("suspended")).status, 200);
  assert.equal((await env.app()).body.access, "suspended", "pauzeren door een beheerder werkt nog");
  assert.equal((await env.setStatus("approved")).status, 200);
  assert.equal((await env.app()).status, 200);
  await process3(env, id);
  assert.equal((await env.act(id, "activate")).status, 200);
  assert.equal((await env.app()).status, 200);
});

test("een klant met een abonnement of lopende proefmaand merkt niets van een nieuwe aanvraag", async (t) => {
  for (const subscription of [{ plan: "growth", status: "active", provider_subscription_id: "sub_1" }, { plan: "growth", status: "trialing", provider_subscription_id: null, current_period_end: new Date(Date.now() + 864e5).toISOString() }]) {
    const env = setup(t, { workspace: { access_status: "approved", access_changed_at: DECIDED }, tables: { subscriptions: [{ workspace_id: W, ...subscription }] } });
    await env.apply();
    assert.equal((await env.app()).status, 200, subscription.status);
  }
});

test("eerlijke proefaanvraag via Aanvragen: eerst wachten, dan zelf starten, dan toegang", async (t) => {
  const env = setup(t);
  await env.apply();
  assert.equal((await env.app()).body.access, "pending");
  const id = env.tables.account_applications[0].id;
  await process3(env, id);
  assert.equal((await env.act(id, "activate")).status, 200);
  assert.equal((await env.app()).body.access, "trial_pending");
  assert.equal((await env.startTrial()).status, 200);
  assert.equal((await env.app()).status, 200);
  assert.equal((await env.startTrial()).status, 409, "maar één proefmaand");
});

test("eerlijke proefaanvraag via Klanten: zelfde stappen, en opnieuw aanvragen omzeilt de start niet", async (t) => {
  const env = setup(t);
  await env.apply();
  assert.equal((await env.setStatus("approved")).status, 200);
  assert.equal(env.tables.account_applications[0].workspace_id, W);
  assert.equal((await env.app()).body.access, "trial_pending");
  await env.apply({ trialRequested: false, message: "Toch zonder proef" });
  assert.equal((await env.app()).body.access, "trial_pending", "de gekoppelde aanvraag is niet te overschrijven");
  assert.equal((await env.startTrial()).status, 200);
  assert.equal((await env.app()).status, 200);
});

test("een gewone aanvraag zonder proefmaand geeft na goedkeuring direct toegang", async (t) => {
  for (const via of ["klanten", "aanvragen"]) {
    const env = setup(t);
    await env.apply({ trialRequested: false, message: "Graag een account" });
    if (via === "klanten") assert.equal((await env.setStatus("approved")).status, 200);
    else {
      const id = env.tables.account_applications[0].id;
      await process3(env, id);
      assert.equal((await env.act(id, "activate")).status, 200);
    }
    assert.equal((await env.app()).status, 200, via);
    await env.apply();
    assert.equal((await env.app()).status, 200, via + ": ook na een valse aanvraag");
  }
});

test("na goedkeuring kan een vreemde de keuze voor de proefmaand niet meer toevoegen", async (t) => {
  const env = setup(t);
  await env.apply({ trialRequested: false, message: "Graag een account" });
  const [app] = env.tables.account_applications;
  await process3(env, app.id);
  await env.apply();
  assert.equal(app.message, "Graag een account");
  assert.equal((await env.act(app.id, "activate")).status, 200);
  assert.equal((await env.app()).status, 200);
});
