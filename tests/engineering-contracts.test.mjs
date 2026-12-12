import test from "node:test";
import assert from "node:assert/strict";
import { connectionCache } from "../src/lib/connection-cache.ts";
import { integrationIssue } from "../src/lib/integration-status.ts";
import { memoryDb, serverLoader } from "./helpers/server-loader.mjs";
import path from "node:path";

test("connection cache shares pending reads only within one scope and drops failed or invalidated results", async () => {
  const calls = [];
  const cache = connectionCache((scope) => new Promise((resolve, reject) => calls.push({ scope, resolve, reject })));
  const first = cache.load("workspace-a:user-a");
  assert.equal(cache.load("workspace-a:user-a"), first);
  const second = cache.load("workspace-b:user-b");
  await Promise.resolve();
  assert.deepEqual(calls.map((r) => r.scope), ["workspace-a:user-a", "workspace-b:user-b"]);
  cache.clear();
  calls[0].resolve([{ provider: "gmail", status: "connected" }]);
  calls[1].resolve([]);
  await Promise.all([first, second]);
  const next = cache.load("workspace-b:user-b");
  assert.notEqual(next, second);
  await Promise.resolve();
  calls[2].reject(new Error("quota"));
  await assert.rejects(next, /quota/);
  const retry = cache.load("workspace-b:user-b");
  await Promise.resolve();
  calls[3].resolve([{ provider: "google_calendar", status: "connected" }]);
  assert.equal((await retry)[0].provider, "google_calendar");
});

test("a stale account/workspace scope cannot hydrate the integration cache", async () => {
  let auth = { workspaceId: "a", user: { id: "alice" } };
  const db = memoryDb({ integration_connections: [
    { workspace_id: "a", provider: "gmail", display_name: "Alice", status: "connected", metadata: { pendingAuth: "secret" } },
    { workspace_id: "b", provider: "gmail", display_name: "Bob", status: "connected", metadata: { check: { reason: "quota" } } },
  ] });
  class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
  const { GET } = serverLoader({
    "@/lib/server/access": { workspace: async () => auth, HttpError, failure: (e) => Response.json({}, { status: e.status }) },
    "@/lib/server/supabase": { adminClient: () => db },
  })("src/app/api/integrations/route.ts");
  const request = (scope) => new Request("https://example.test/api/integrations", { headers: { "X-Mavix-Scope": scope } });
  const one = await (await GET(request("a:alice"))).json();
  assert.deepEqual(one.connections.map((row) => row.display_name), ["Alice"]);
  assert.ok(!JSON.stringify(one).includes("secret"));
  auth = { workspaceId: "b", user: { id: "bob" } };
  assert.equal((await GET(request("a:alice"))).status, 409);
  const two = await (await GET(request("b:bob"))).json();
  assert.deepEqual(two.connections.map((row) => [row.display_name, row.issue]), [["Bob", "quota"]]);
  assert.equal(integrationIssue("error"), "temporary");
});

test("Search Console compares calendar windows even if its API omits zero-activity days", () => {
  const { searchWindows } = serverLoader({})("src/lib/server/insights.ts");
  const daily = [{ date: "2026-01-02", clicks: 4, impressions: 9 }, { date: "2026-02-02", clicks: 0, impressions: 2 }];
  const result = searchWindows({ range: { start: "2026-01-01", end: "2026-02-25" }, daily });
  assert.deepEqual(result.range, { start: "2026-01-29", end: "2026-02-25", previousStart: "2026-01-01", previousEnd: "2026-01-28" });
  assert.deepEqual(result.metrics.map((m) => [m.value, m.previous]), [[0, 4], [2, 9]]);
});

test("budget includes more than 1,000 historical rows and concurrent reservations across workspaces", async (t) => {
  const now = new Date().toISOString();
  const tables = { workspaces: [{ id: "a" }, { id: "b" }], ai_usage: Array.from({ length: 1100 }, (_, i) => ({
    id: String(i), workspace_id: "b", status: "succeeded", feature: "inbox_reply", cost_micro_usd: 100, created_at: now,
  })) };
  const db = memoryDb(tables, { uuid: true });
  const { metered, reservationMicroUsd } = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db },
  })("src/lib/server/ai-usage.ts");
  const old = process.env.AI_GLOBAL_MONTHLY_BUDGET_USD;
  t.after(() => { if (old === undefined) delete process.env.AI_GLOBAL_MONTHLY_BUDGET_USD; else process.env.AI_GLOBAL_MONTHLY_BUDGET_USD = old; });
  process.env.AI_GLOBAL_MONTHLY_BUDGET_USD = String((109_900 + reservationMicroUsd("inbox_reply")) / 1e6);
  let calls = 0;
  await assert.rejects(metered({ workspaceId: "a", user: { id: "a" } }, "inbox_reply", async () => ++calls), /budget/);
  assert.equal(calls, 0);
  process.env.AI_GLOBAL_MONTHLY_BUDGET_USD = String((110_000 + reservationMicroUsd("inbox_reply")) / 1e6);
  tables.ai_usage = tables.ai_usage.map((row) => ({ ...row, workspace_id: "historical" }));
  const run = (id) => metered({ workspaceId: id, user: { id } }, "inbox_reply", async () => ++calls);
  await Promise.allSettled([run("a"), run("b")]);
  assert.ok(calls <= 1);
});

test("usage and credit reports reject incomplete database pages", async () => {
  const row = { workspace_id: "a", status: "succeeded", feature: "inbox_reply", created_at: new Date().toISOString() };
  const db = memoryDb({ workspaces: [{ id: "a" }], ai_usage: [row, { ...row }] }, { maxRows: 1 });
  const { usageSummary, creditSummary } = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db },
  })("src/lib/server/ai-usage.ts");
  await assert.rejects(usageSummary("a"), /niet volledig/);
  await assert.rejects(creditSummary("a"), /niet volledig/);
});

test("video quote is bound to the workspace, user, exact parameters and expiration", (t) => {
  const old = process.env.OAUTH_ENCRYPTION_KEY;
  process.env.OAUTH_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  t.after(() => { if (old === undefined) delete process.env.OAUTH_ENCRYPTION_KEY; else process.env.OAUTH_ENCRYPTION_KEY = old; });
  const { issueVideoQuote, confirmedVideoCredits } = serverLoader({})("src/lib/server/media-quote.ts");
  const input = { model: "fixture", prompt: "demo", duration: 5 };
  const { quote } = issueVideoQuote("a", "alice", input, 10, 0);
  assert.equal(confirmedVideoCredits("a", "alice", input, quote, 1), 10);
  assert.throws(() => confirmedVideoCredits("b", "alice", input, quote, 1), /prijsopgave/);
  assert.throws(() => confirmedVideoCredits("a", "bob", input, quote, 1), /prijsopgave/);
  assert.throws(() => confirmedVideoCredits("a", "alice", { ...input, duration: 10 }, quote, 1), /prijsopgave/);
  assert.throws(() => confirmedVideoCredits("a", "alice", input, quote, 300_000), /prijsopgave/);
});
