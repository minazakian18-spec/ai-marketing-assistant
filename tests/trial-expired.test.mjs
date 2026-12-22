import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";

// A free trial month has no Stripe subscription, so nothing changes its status
// when it is over. Cron and background work do not pass the sign-in check, so
// the plan itself must say that paid AI and media credits have stopped.

const DAY = 864e5;
const trial = (days) => ({ workspace_id: "w1", plan: "growth", status: "trialing", billing_interval: "month", provider_subscription_id: null, current_period_end: new Date(Date.now() + days * DAY).toISOString() });

function setup(t, subscription) {
  t.mock.method(console, "info", () => {});
  t.mock.method(console, "error", () => {});
  const tables = {
    workspaces: [{ id: "w1", deleted_at: null, access_status: "approved" }],
    subscriptions: subscription ? [subscription] : [],
    business_profiles: [{ workspace_id: "w1", version: 1, data: { profile: { name: "Trattoria" }, posts: [], review: { settings: { mode: "auto", enabled: true, autoPublishMinRating: 4 }, reviews: [] } } }],
    automation_permissions: [{ workspace_id: "w1", workflow: "review_auto_reply", enabled: true, updated_by: "u1" }],
    // Auto Reply has been running for a while.
    automation_runs: [{ id: "s", workspace_id: "w1", workflow: "review_auto_reply", item_id: "__since__", status: "skipped", created_at: "2026-01-01T00:00:00.000Z" }],
    ai_usage: [],
  };
  const db = memoryDb(tables, { uuid: true });
  const google = { listed: 0, posted: [] };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => "https://mafix.test" },
    [path.resolve("src/lib/server/google-business.ts")]: {
      listGoogleReviews: async () => (google.listed++, { reviews: [{ id: "r1", rating: 5, comment: "Heerlijk gegeten!", reply: null, createTime: new Date().toISOString(), reviewer: { name: "Sanne", anonymous: false } }] }),
      putReviewReply: async (_w, id, text) => google.posted.push([id, text]),
    },
    [path.resolve("src/lib/server/ai.ts")]: { generateReviewReply: async () => "Dank je wel!" },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  return { tables, load, google };
}
const metered = async (env) => {
  let called = 0;
  const run = env.load("src/lib/server/ai-usage.ts").metered({ workspaceId: "w1", user: { id: "u1" } }, "research", async () => ++called);
  const error = await run.then(() => null, (e) => e);
  return { called, error };
};

test("verlopen proefmaand: geen AI, ook niet op de achtergrond, en niets gereserveerd", async (t) => {
  const env = setup(t, trial(-1));
  const { called, error } = await metered(env);
  assert.equal(called, 0);
  assert.equal(error.status, 402);
  assert.equal(env.tables.ai_usage.length, 0);
});

test("lopende proefmaand, betaald abonnement en beta houden hun AI", async (t) => {
  for (const [name, sub] of [
    ["proefmaand", trial(5)],
    ["betaald", { ...trial(5), status: "active", provider_subscription_id: "sub_1" }],
    // Stripe decides when its own trial ends; a late webhook must not stop a paying customer.
    ["Stripe-proef", { ...trial(-1), provider_subscription_id: "sub_1" }],
    ["beta", null],
  ]) {
    const { called, error } = await metered(setup(t, sub));
    assert.equal(error, null, name);
    assert.equal(called, 1, name);
  }
});

test("verlopen proefmaand krijgt geen nieuwe media-credits, een lopende wel", async (t) => {
  const s = { planCredits: { starter: 10, growth: 20, autopilot: 30 } };
  const allowance = async (sub) => (await setup(t, sub).load("src/lib/server/media-credits.ts").allowanceOf("w1", s)).credits;
  assert.equal(await allowance(trial(-1)), 0);
  assert.equal(await allowance(trial(5)), 20);
});

test("automatisch antwoorden stopt na de proefmaand en pakt de review op zodra er weer een abonnement is", async (t) => {
  const env = setup(t, trial(-1));
  const auto = env.load("src/lib/server/automation.ts");
  assert.deepEqual(await auto.runScheduled(), { processed: 0 });
  assert.deepEqual((await auto.dryRunReviewReplies()).workspaces[0].items, []);
  assert.deepEqual([env.google.listed, env.google.posted.length, env.tables.ai_usage.length, env.tables.automation_runs.length], [0, 0, 0, 1], "geen kosten en de review geldt niet als afgehandeld");
  Object.assign(env.tables.subscriptions[0], { status: "active", provider_subscription_id: "sub_1" });
  await auto.runScheduled();
  assert.deepEqual(env.google.posted, [["r1", "Dank je wel!"]]);
});
