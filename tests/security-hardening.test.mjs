import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { memoryDb, serverLoader, testSession, verifiedFactor } from "./helpers/server-loader.mjs";

// Regression tests of the security programme (docs/security/SECURITY_TESTS.md).
// Synthetic data only. Values that look like keys are assembled at run time.

const origin = "https://mafix.test";
const W1 = "11111111-1111-4111-8111-111111111111", W2 = "22222222-2222-4222-8222-222222222222";
const U = (n) => "00000000-0000-4000-8000-0000000000" + String(n).padStart(2, "0");
const quiet = async (fn) => {
  const saved = [console.error, console.warn, console.info];
  const lines = [];
  console.error = console.warn = console.info = (...a) => lines.push(a.join(" "));
  try { return Object.assign([await fn()], { lines }); } finally { [console.error, console.warn, console.info] = saved; }
};
function app(tables, { user = U(1), email = "eigenaar@voorbeeld.test", session, mfa = false, rpc, storage, mocks = {} } = {}) {
  const db = memoryDb(tables, { uuid: true });
  if (rpc) db.rpc = rpc(db.rpc);
  if (storage) db.storage = storage;
  db.auth = {
    getUser: async () => ({ data: { user: user && { id: user, email, ...(mfa ? { factors: [verifiedFactor] } : {}) } }, error: null }),
    getSession: async () => session || testSession(user, { aal: mfa ? "aal2" : "aal1" }),
    admin: { getUserById: async (id) => ({ data: { user: { id, email: id.slice(-2) + "@voorbeeld.test" } } }) },
  };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) },
    ...mocks,
  });
  return { db, load };
}
const req = (url, method, body, headers = {}) => new Request(origin + url, { method, headers: { origin, "content-type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
const workspaces = () => [{ id: W1, deleted_at: null, access_status: "approved" }, { id: W2, deleted_at: null, access_status: "approved" }];
const member = (user_id, workspace_id, role) => ({ user_id, workspace_id, role, created_at: "1" });

// ------------------------------------------------------------------- team
const team = () => ({
  workspaces: workspaces(),
  workspace_members: [member(U(1), W1, "OWNER"), member(U(2), W1, "ADMIN"), member(U(3), W1, "MEMBER"), member(U(9), W2, "MEMBER"), member(U(8), W2, "OWNER")],
  workspace_invites: [{ id: U(50), workspace_id: W1, status: "pending", email: "a@x.test", role: "MEMBER", expires_at: "2999" }, { id: U(51), workspace_id: W2, status: "pending", email: "b@x.test", role: "MEMBER", expires_at: "2999" }],
  audit_logs: [],
});
const removeMember = (a, body) => quiet(() => a.load("src/app/api/team/members/route.ts").DELETE(req("/api/team/members", "DELETE", body)));

test("removing a member: owner only, own workspace only, never the owner, access ends at once", async () => {
  const t = team();
  assert.equal((await removeMember(app(t), { userId: U(3) }))[0].status, 200);
  assert.ok(!t.workspace_members.some((m) => m.user_id === U(3)));
  assert.ok(t.audit_logs.some((l) => l.event === "member_removed" && l.workspace_id === W1));
  await assert.rejects(app(t, { user: U(3) }).load("src/lib/server/access.ts").workspace(), (e) => e.status === 403);
  for (const [label, user, target, status] of [["admin", U(2), U(3), 403], ["member of another workspace", U(9), U(3), 403], ["other customer's member", U(1), U(9), 404], ["owner removes self", U(1), U(1), 400]]) {
    const x = team();
    assert.equal((await removeMember(app(x, { user }), { userId: target }))[0].status, status, label);
    assert.equal(x.workspace_members.length, 5, label);
  }
  const x = team();
  x.workspace_members.push(member(U(4), W1, "OWNER"));
  assert.equal((await removeMember(app(x), { userId: U(4) }))[0].status, 404, "an owner is never removed");
});

test("removing a member needs a recent sign-in; an invitation of another workspace cannot be withdrawn", async () => {
  const t = team();
  const [r] = await removeMember(app(t, { session: testSession(U(1), { signedInAgoMs: 3_600_000 }) }), { userId: U(3) });
  assert.equal((await r.json()).access, "reauth_required");
  assert.equal(t.workspace_members.length, 5);
  assert.equal((await removeMember(app(t), { inviteId: U(51) }))[0].status, 404);
  assert.equal((await removeMember(app(t), { inviteId: U(50) }))[0].status, 200);
  assert.deepEqual(t.workspace_invites.map((i) => i.status), ["revoked", "pending"]);
});

// ----------------------------------------------------------- emergency
const controls = (rows = []) => ({ workspaces: workspaces(), emergency_controls: rows, audit_logs: [], platform_admins: [{ user_id: U(1) }], ai_usage: [] });
const off = (control, scope = "*") => ({ control, scope, reason: "test", disabled_at: "2026-12-22" });

test("emergency controls: everywhere or for one workspace, and a refused action never reaches the platform", async (t) => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => (calls++, Response.json({}));
  t.after(() => { globalThis.fetch = real; });
  const all = app(controls([off("social")])).load("src/lib/server/emergency.ts");
  await assert.rejects(all.assertEnabled("social", W1), (e) => e.status === 503);
  await all.assertEnabled("email", W1);
  const one = app(controls([off("email", W2)])).load("src/lib/server/emergency.ts");
  await one.assertEnabled("email", W1);
  await assert.rejects(one.assertEnabled("email", W2));
  const meta = app(controls([off("integration:meta")])).load("src/lib/server/emergency.ts");
  await assert.rejects(meta.platformFetch("integration:meta", "https://graph.facebook.test/x"));
  assert.equal(calls, 0);
  await meta.platformFetch("integration:google", "https://google.test/x");
  assert.equal(calls, 1);
});

test("emergency controls fail safely: unreadable means refused, a typing error in the hosting variable stops everything", async (t) => {
  t.after(() => delete process.env.MAFIX_EMERGENCY_OFF);
  const broken = app({ ...controls(), failTable: "emergency_controls" }).load("src/lib/server/emergency.ts");
  await quiet(async () => {
    await assert.rejects(broken.assertEnabled("ai"));
    assert.equal(await broken.isOff("jobs"), true);
  });
  const e = app(controls()).load("src/lib/server/emergency.ts");
  process.env.MAFIX_EMERGENCY_OFF = "ai";
  await assert.rejects(e.assertEnabled("ai"));
  await e.assertEnabled("email");
  for (const v of ["all", "ai,scoial"]) {
    process.env.MAFIX_EMERGENCY_OFF = v;
    await assert.rejects(e.assertEnabled("email"), undefined, v);
  }
});

test("emergency controls: AI and review replies stop before any cost or public text", async () => {
  const t = controls([off("ai"), off("reviews")]);
  const a = app(t);
  let called = false;
  await assert.rejects(a.load("src/lib/server/ai-usage.ts").metered({ workspaceId: W1, user: { id: U(1) } }, "inbox_reply", async () => (called = true)), (e) => e.status === 503);
  assert.equal(called, false);
  assert.equal(t.ai_usage.length, 0);
  await assert.rejects(a.load("src/lib/server/google-business.ts").putReviewReply(W1, "accounts/1/locations/1/reviews/1", "x"), (e) => e.status === 503);
});

test("every outward path asks the emergency controls first", () => {
  const src = (f) => fs.readFileSync("src/lib/server/" + f, "utf8");
  for (const [file, needle] of [["ai-usage.ts", 'assertEnabled("ai"'], ["media-credits.ts", 'assertEnabled("ai"'], ["instagram-publish.ts", 'assertEnabled("social"'], ["google-business.ts", 'assertEnabled("reviews"'], ["gmail-api.ts", 'assertEnabled("email"'], ["email-campaigns.ts", 'assertEnabled("email"'], ["automation.ts", 'isOff(["jobs"']]) assert.ok(src(file).includes(needle), file);
  // Direct calls to Google or Meta outside platformFetch: only revoking access is allowed.
  for (const f of fs.readdirSync("src/lib/server").filter((f) => f.endsWith(".ts") && f !== "emergency.ts"))
    for (const m of src(f).matchAll(/(?<![\w.])fetch\(\s*[^\n]*(googleapis\.com|graph\.(facebook|instagram)\.com)[^\n]*/g)) assert.ok(/\/revoke|pagespeedonline/.test(m[0]), f + ": " + m[0].slice(0, 90));
});

test("changing an emergency control: staff with two-step verification and a recent sign-in, with a reason and an audit row", async () => {
  const put = (a, body) => quiet(() => a.load("src/app/api/admin/controls/route.ts").PUT(req("/api/admin/controls", "PUT", body)));
  const body = { control: "social", off: true, reason: "Verkeerde berichten" };
  const t = controls();
  assert.equal((await put(app(t), body))[0].status, 403, "no two-step verification");
  assert.equal((await put(app(t, { user: U(2), mfa: true }), body))[0].status, 403, "not staff");
  assert.equal((await put(app(t, { mfa: true, session: testSession(U(1), { aal: "aal2", signedInAgoMs: 7_200_000 }) }), body))[0].status, 403, "old session");
  assert.equal(t.emergency_controls.length, 0);
  const ok = app(t, { mfa: true });
  assert.equal((await put(ok, { ...body, reason: "" }))[0].status, 400);
  assert.equal((await put(ok, { ...body, control: "alles" }))[0].status, 400);
  assert.equal((await put(ok, body))[0].status, 200);
  assert.equal(t.emergency_controls[0].control, "social");
  assert.equal(t.audit_logs[0].event, "emergency_off:social");
  assert.equal((await put(ok, { control: "social", off: false }))[0].status, 200);
  assert.equal(t.emergency_controls.length, 0);
});

// -------------------------------------------------------------- AI budget
test("AI: one day can never use more than the daily budget of all customers together, and staff get one alert per step", async (t) => {
  t.after(() => { delete process.env.AI_GLOBAL_DAILY_BUDGET_USD; delete process.env.AI_GLOBAL_MONTHLY_BUDGET_USD; });
  process.env.AI_GLOBAL_MONTHLY_BUDGET_USD = "8";
  const now = new Date().toISOString();
  const spent = (usd) => ({ ...controls(), ai_usage: [{ workspace_id: W2, user_id: U(8), feature: "agent", status: "succeeded", input_tokens: 1, output_tokens: 1, cost_micro_usd: Math.round(usd * 1e6), created_at: now }] });
  const run = (a) => quiet(() => a.load("src/lib/server/ai-usage.ts").metered({ workspaceId: W1, user: { id: U(1) } }, "inbox_reply", async () => "ok").catch((e) => e));
  const over = await run(app(spent(4.1)));
  assert.match(over[0].message, /vandaag/, "default: half of the monthly budget");
  const near = app(spent(3.4));
  const first = await run(near), second = await run(near);
  assert.equal(first[0], "ok");
  const alerts = (r) => r.lines.filter((l) => l.includes("ai_budget_alert") && l.includes('"day"'));
  assert.equal(alerts(first).length, 1);
  assert.match(alerts(first)[0], /"percent":80/);
  assert.equal(alerts(second).length, 0, "not repeated");
  process.env.AI_GLOBAL_DAILY_BUDGET_USD = "0";
  assert.equal((await run(app(spent(0))))[0].status, 503, "0 stops all AI");
});

// ------------------------------------------------------------------- files
const bytes = (...parts) => new Uint8Array(Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p)))));
const PNG = bytes([0x89], "PNG\r\n", [0x1a, 0x0a], "xxxxxxxx");
test("uploads: the contents decide, not the name or type the browser sends", async () => {
  const { fileProblem } = app({}).load("src/lib/server/file-check.ts");
  const f = (type, content) => fileProblem(new Blob([content], { type }));
  for (const [type, content] of [["image/png", PNG], ["image/jpeg", bytes([0xff, 0xd8, 0xff, 0xe0])], ["image/gif", "GIF89a..."], ["image/webp", "RIFF0000WEBPVP8 "], ["video/mp4", bytes([0, 0, 0, 24], "ftypisom")], ["video/webm", bytes([0x1a, 0x45, 0xdf, 0xa3])], ["audio/mpeg", "ID3...."], ["application/pdf", "%PDF-1.7"], ["text/csv", "naam;e-mail\r\nÉva;x"], ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes("PK", [3, 4])]]) assert.equal(await f(type, content), null, type);
  for (const [type, content] of [["image/png", "<html><script>"], ["image/jpeg", PNG], ["application/pdf", "MZ\x90\x00"], ["text/plain", bytes("MZ", [0, 1])], ["video/mp4", "<svg>"], ["application/x-msdownload", "MZ"], ["image/png", ""]]) assert.equal(await f(type, content), "type", type);
});

test("SVG logos: a normal logo passes, anything that can run or load something is refused", async () => {
  const { unsafeSvg } = app({}).load("src/lib/server/file-check.ts");
  const svg = (x) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${x}</svg>`;
  for (const good of [`<path d="M0 0"/>`, `<defs><linearGradient id="a"/></defs><rect fill="url(#a)"/>`, `<use href="#a"/>`, `<style>.a{fill:#fff}</style><title>Logo online = beter</title>`.replace("online = ", "online: "), `<image href="data:image/png;base64,AAAA"/>`]) assert.equal(unsafeSvg(svg(good)), false, good);
  for (const bad of ["<script>x</script>", "<SCRIPT/>", `<rect onload="x"/>`, `<rect/onclick=x>`, "<foreignObject/>", `<a href="javascript:x"/>`, `<a href="java&#115;cript:x"/>`, `<image href="https://evil.test/x"/>`, `<use xlink:href="//evil.test/x"/>`, `<style>@import "x"</style>`, `<rect style="fill:url(https://evil.test)"/>`, `<animate attributeName="href"/>`, "<x:script/>"]) assert.equal(unsafeSvg(svg(bad)), true, bad);
  assert.equal(unsafeSvg("<!DOCTYPE svg [<!ENTITY x 'y'>]>" + svg("")), true);
  assert.equal(unsafeSvg("just text"), true);
});

test("library upload: a disguised file is refused before storage, and the stored name uses the real type", async () => {
  const stored = [];
  const storage = { from: () => ({ upload: async (p, _f, o) => (stored.push([p, o.contentType]), { error: null }), remove: async () => ({ error: null }) }) };
  const t = { ...controls(), library_files: [], subscriptions: [] };
  const lib = app(t, { storage, rpc: (base) => async (n, a) => (n === "library_usage" ? { data: 0, error: null } : base(n, a)) }).load("src/lib/server/library.ts");
  const ctx = { workspaceId: W1, userId: U(1) };
  await assert.rejects(lib.uploadFiles(ctx, [new File(["<html>"], "foto.png", { type: "image/png" })], {}), (e) => e.status === 415);
  assert.equal(stored.length, 0);
  await lib.uploadFiles(ctx, [new File([PNG], "foto.php", { type: "image/png" })], {});
  assert.match(stored[0][0], new RegExp("^" + W1 + "/[0-9a-f-]+\\.png$"));
});

test("contact import: refuses huge, unpacking and endless files with a clear reason, never a silent part", async () => {
  const { parseContactFile, unzippedSize, ImportLimitError } = app({}).load("src/lib/contact-import.ts");
  const sheet = await parseContactFile(new File(["naam,e-mail\nAda,a@x.test"], "a.csv"));
  assert.deepEqual(sheet.rows, [["Ada", "a@x.test"]]);
  await assert.rejects(parseContactFile(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "a.csv")), ImportLimitError);
  await assert.rejects(parseContactFile(new File(["e\n" + "a@x.test\n".repeat(20_001)], "a.csv")), /20\.000 rijen/);
  await assert.rejects(parseContactFile(new File(["a,".repeat(150)], "a.csv")), /100 kolommen/);
  // A zip whose directory promises 4 GB.
  const zip = Buffer.alloc(30 + 47 + 22);
  zip.writeUInt32LE(0x04034b50, 0);
  zip.writeUInt32LE(0x02014b50, 30); zip.writeUInt32LE(0xfffffff0, 54); zip.writeUInt16LE(1, 58);
  zip.writeUInt32LE(0x06054b50, 77); zip.writeUInt16LE(1, 87); zip.writeUInt32LE(30, 93);
  const buffer = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length);
  assert.equal(unzippedSize(buffer), 0xfffffff0);
  await assert.rejects(parseContactFile(new File([zip], "a.xlsx")), ImportLimitError);
  assert.equal(unzippedSize(new Uint8Array([0x50, 0x4b, 3, 4, ...new Array(40).fill(0)]).buffer), Infinity, "damaged zip");
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["naam"], ["Ada"]]));
  assert.deepEqual((await parseContactFile(new File([XLSX.write(book, { type: "buffer", bookType: "xlsx" })], "a.xlsx"))).rows, [["Ada"]], "a real Excel file still works");
});

test("exports: a cell that looks like a formula stays text", () => {
  const { contactsCsv } = app({}).load("src/lib/contact-analysis.ts");
  const c = { id: "1", firstName: '=HYPERLINK("http://evil.test")', lastName: "+1", email: "@x", status: "x", source: "import", createdAt: "2026-01-01" };
  const row = contactsCsv([c], () => "-bron").split("\r\n")[1];
  assert.ok(row.startsWith(`"'=HYPERLINK(`) && row.includes(";'+1;'@x;") && row.includes("'-bron"));
  assert.match(fs.readFileSync("src/components/seo/seo-dashboard.tsx", "utf8"), /\[=\+\\-@\\t\]/);
});

// ------------------------------------------------------------- requests
test("request size: small limits on public and account endpoints, the library keeps its own", () => {
  const { bodyTooLarge, bodyLimit } = app({}).load("src/lib/security.ts");
  assert.equal(bodyTooLarge("/api/auth/login", "70000"), true);
  assert.equal(bodyTooLarge("/api/auth/login", "500"), false);
  assert.equal(bodyTooLarge("/api/webhooks/meta", String(2 * 1024 * 1024)), true);
  assert.equal(bodyTooLarge("/api/workspace", String(5 * 1024 * 1024)), false);
  assert.equal(bodyTooLarge("/api/workspace", "-1") && bodyTooLarge("/api/workspace", "abc"), true);
  assert.ok(bodyLimit("/api/library/files") > 200e6);
});

test("contact form: sends visitors back only to the website the form was on", async () => {
  const key = "k".repeat(32);
  const post = async (redirect, headers) => {
    const a = app({ contact_sources: [{ id: "s", workspace_id: W1, public_key: key, kind: "webform", active: true, config: {} }], contact_source_items: [] });
    const r = await a.load("src/app/api/contacts/intake/route.ts").POST(new Request(origin + "/api/contacts/intake", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams({ source: key, email: "a@x.test", redirect }) }));
    return r.headers.get("location");
  };
  assert.equal(await post("https://www.bakker.test/dank", { origin: "https://bakker.test" }), "https://www.bakker.test/dank");
  assert.equal(await post("https://bakker.test/dank", { referer: "https://bakker.test/contact" }), "https://bakker.test/dank");
  for (const [to, h] of [["https://evil.test/", { origin: "https://bakker.test" }], ["https://evil.test/", {}], ["javascript:alert(1)", { origin: "https://bakker.test" }], ["https://bakker.test@evil.test/", { origin: "https://bakker.test" }]]) assert.equal(await post(to, h), origin + "/nieuwsbrief/status?s=received", to);
});

test("content security policy: strict scripts with a fresh nonce, report-only until it is enforced", () => {
  const { cspHeaders, cspNonce } = app({}).load("src/lib/csp.ts");
  assert.notEqual(cspNonce(), cspNonce());
  const report = cspHeaders("abc", { supabaseUrl: "https://p.supabase.co/x" });
  assert.deepEqual(Object.keys(report), ["Content-Security-Policy-Report-Only"], "a second enforced header without nonce would hide the nonce from Next.js");
  const strict = cspHeaders("abc", { enforce: true })["Content-Security-Policy"];
  const script = strict.split("; ").find((d) => d.startsWith("script-src "));
  assert.equal(script, "script-src 'self' 'nonce-abc' 'strict-dynamic'");
  assert.match(fs.readFileSync("next.config.ts", "utf8"), /object-src 'none'; frame-ancestors 'self'; form-action 'self' https:/);
});

test("policy reports: logged without addresses, tokens or page content, and never more than 30 a minute", async () => {
  const { POST } = app({}).load("src/app/api/csp-report/route.ts");
  const send = (body) => POST(new Request(origin + "/api/csp-report", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  const r = await quiet(async () => {
    await send({ "csp-report": { "effective-directive": "script-src", "blocked-uri": "https://evil.test/x?token=GEHEIM", "document-uri": origin + "/reset?code=GEHEIM", "script-sample": "GEHEIM" } });
    await send("geen json");
    for (let i = 0; i < 60; i++) await send({ "csp-report": { "effective-directive": "x\ny", "blocked-uri": "inline" } });
  });
  assert.ok(r.lines.length <= 30 && r.lines[0].includes("evil.test") && !r.lines.join().includes("GEHEIM"));
});

// --------------------------------------------------------------- jobs
test("scheduled jobs: closed without a long secret, and a second start within minutes is skipped", async (t) => {
  t.after(() => delete process.env.CRON_SECRET);
  const secret = "synthetisch-" + "x".repeat(24);
  const seen = new Set();
  const a = app({}, { rpc: () => async (_n, args) => ({ data: !seen.has(args.p_key) && !!seen.add(args.p_key), error: null }) });
  const { cronAuthorized, cronSlot } = a.load("src/lib/server/cron-auth.ts");
  const call = (v) => cronAuthorized(new Request(origin, { headers: v ? { authorization: "Bearer " + v } : {} }));
  delete process.env.CRON_SECRET;
  assert.equal(call("") || call("undefined"), false);
  process.env.CRON_SECRET = "kort";
  assert.equal(call("kort"), false);
  process.env.CRON_SECRET = secret;
  assert.deepEqual([call(secret), call(secret + "x"), call()], [true, false, false]);
  const r = await quiet(async () => [await cronSlot("reviews"), await cronSlot("reviews"), await cronSlot("contacts")]);
  assert.deepEqual(r[0], [true, false, true]);
  const down = app({}, { rpc: () => async () => ({ data: null, error: { code: "x" } }) }).load("src/lib/server/cron-auth.ts");
  assert.equal((await quiet(() => down.cronSlot("reviews")))[0], false);
});

// -------------------------------------------------- Google disconnect
test("disconnecting a Google service: the grant is revoked only when nothing else in Mafix uses that account", async (t) => {
  const real = globalThis.fetch;
  let revoked = 0;
  globalThis.fetch = async (u) => (String(u).includes("/revoke") && revoked++, new Response(""));
  t.after(() => { globalThis.fetch = real; });
  const token = { refresh_token: "synthetisch" };
  const conn = (provider, status, account_email = "a@x.test", workspace_id = W1) => ({ provider, status, account_email, workspace_id });
  const run = (rows, email = "a@x.test", tk = token) => quiet(() => app({ integration_connections: rows }).load("src/lib/server/google-account.ts").revokeIfUnused(W1, email, tk));
  assert.equal((await run([conn("gmail", "disconnected", null), conn("google_calendar", "connected")]))[0], false);
  assert.equal((await run([conn("google_business", "connected", "a@x.test", W2)]))[0], false, "the same account in another workspace");
  assert.equal((await run([conn("google_ads", "connected", null)]))[0], false, "an unknown account in this workspace may be the same one");
  assert.equal((await run([], null))[0], false);
  assert.equal((await run([], "a@x.test", null))[0], false);
  assert.equal(revoked, 0);
  assert.equal((await run([conn("google_calendar", "connected", "ander@x.test")]))[0], true);
  assert.equal(revoked, 1);
});

// --------------------------------------------------- keys and secrets
const KEY = (n) => Buffer.alloc(32, n).toString("base64");
test("key rotation: old tokens stay readable, new ones use the new key, a wrong key or workspace opens nothing", async (t) => {
  t.after(() => { delete process.env.OAUTH_ENCRYPTION_KEY; delete process.env.OAUTH_ENCRYPTION_KEY_PREVIOUS; });
  process.env.OAUTH_ENCRYPTION_KEY = KEY(1);
  const c = app({}).load("src/lib/server/crypto.ts");
  const row = (workspace_id, provider) => ({ workspace_id, provider, encrypted_credentials: c.encrypt({ access_token: "t-" + provider }, workspace_id + ":" + provider) });
  const tables = { integration_connections: [row(W1, "gmail"), row(W2, "instagram")] };
  assert.throws(() => c.decrypt(tables.integration_connections[0].encrypted_credentials, W2 + ":gmail"));
  process.env.OAUTH_ENCRYPTION_KEY = KEY(2);
  assert.throws(() => c.decrypt(tables.integration_connections[0].encrypted_credentials, W1 + ":gmail"));
  process.env.OAUTH_ENCRYPTION_KEY_PREVIOUS = KEY(1);
  tables.integration_connections.push(row(W1, "google_ads"), { workspace_id: W1, provider: "x", encrypted_credentials: "kapot" });
  const { reencrypt } = await import("../scripts/reencrypt-credentials.mjs");
  const base = memoryDb(tables);
  const db = { from: (n) => { const q = base.from(n), sel = q.select.bind(q); q.select = (...a) => { const r = sel(...a); r.not ??= () => r; return r; }; return q; } };
  const before = JSON.stringify(tables);
  assert.deepEqual(await reencrypt(db, false), { total: 4, current: 1, converted: 0, wouldConvert: 2, unreadable: 1, changedMeanwhile: 0 });
  assert.equal(JSON.stringify(tables), before, "a dry run writes nothing");
  assert.equal((await reencrypt(db, true)).converted, 2);
  delete process.env.OAUTH_ENCRYPTION_KEY_PREVIOUS;
  assert.equal(c.decrypt(tables.integration_connections[0].encrypted_credentials, W1 + ":gmail").access_token, "t-gmail");
  assert.equal((await reencrypt(db, true)).converted, 0, "repeating is harmless");
});

test("start-up check: names and reasons only; a secret in a public variable stops the start", async () => {
  const { envProblems, SERVER_ONLY_NAMES } = app({}).load("src/lib/server/env.ts");
  const good = { APP_URL: "https://mafix.test", NEXT_PUBLIC_SUPABASE_URL: "https://p.test", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_synthetisch", SUPABASE_SERVICE_ROLE_KEY: "synthetisch-".repeat(4), OAUTH_ENCRYPTION_KEY: KEY(3) };
  assert.deepEqual(envProblems(good), []);
  assert.deepEqual(envProblems({ ...good, OAUTH_ENCRYPTION_KEY: "te-kort" }).map((p) => [p.name, p.level]), [["OAUTH_ENCRYPTION_KEY", "error"]]);
  assert.ok(envProblems({}).length >= 5);
  const leak = envProblems({ ...good, NEXT_PUBLIC_X: good.SUPABASE_SERVICE_ROLE_KEY });
  assert.deepEqual(leak.map((p) => p.name), ["NEXT_PUBLIC_X"]);
  assert.ok(!JSON.stringify([leak, envProblems({ ...good, CRON_SECRET: "kortgeheim" })]).match(/synthetisch|kortgeheim/));
  assert.ok(SERVER_ONLY_NAMES.every((n) => !n.startsWith("NEXT_PUBLIC_")));
});

test("secret scan: finds every kind in source and in the browser build, and prints no value", async (t) => {
  const { scanText, scanBuild, PATTERNS } = await import("../scripts/secret-scan.mjs");
  const x = (n) => "a1B2".repeat(12).slice(0, n);
  const samples = ["sb_" + "secret_" + x(20), "sk" + "-proj-" + x(40), "GOC" + "SPX-" + x(28), "wh" + "sec_" + x(32), "EA" + "A" + x(44), "gh" + "p_" + x(40), "-----BEGIN " + "PRIVATE KEY-----", "sk" + "_live_" + x(24), "AI" + "za" + x(35)];
  for (const s of samples) assert.equal(scanText("const k = '" + s + "';").length, 1, s.slice(0, 6));
  assert.deepEqual(scanText("SUPABASE_SERVICE_ROLE_KEY= sb_publishable_abc sk-example"), []);
  assert.ok(Object.keys(PATTERNS).length >= samples.length);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scan-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(dir + "/ok.js", "console.log(process.env.NEXT_PUBLIC_X, 1)");
  assert.deepEqual(scanBuild(dir, {}).found, []);
  fs.writeFileSync(dir + "/lek.js", 'fetch("x",{k:"synthetische-waarde-123"})');
  fs.writeFileSync(dir + "/naam.js", "process.env.OPENAI_API_KEY");
  fs.writeFileSync(dir + "/a.js.map", "{}");
  const { found } = scanBuild(dir, { OPENAI_API_KEY: "synthetische-waarde-123" });
  assert.deepEqual(found.map((f) => f[1]).sort(), ["name of a server variable", "public source map", "value of OPENAI_API_KEY"]);
  assert.ok(!JSON.stringify(found).includes("synthetische-waarde"));
});

test("server modules cannot be bundled for the browser", () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + "/" + e.name) : [d + "/" + e.name]));
  for (const f of walk("src/lib/server").filter((f) => f.endsWith(".ts"))) assert.match(fs.readFileSync(f, "utf8"), /import ['"]server-only['"]/, f);
  for (const f of walk("src").filter((f) => /\.tsx?$/.test(f))) {
    const s = fs.readFileSync(f, "utf8");
    if (!/^\s*["']use client["']/.test(s)) continue;
    assert.doesNotMatch(s, /^import (?!type)[^;]*lib\/server\//m, f + " imports a server module");
    assert.doesNotMatch(s, /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)/, f + " reads a server variable");
  }
});

test("privacy export: everything about this person, nothing of others and no credentials", async () => {
  const t = { workspaces: workspaces(), workspace_members: [member(U(1), W1, "OWNER"), member(U(8), W2, "OWNER")], profiles: [{ id: U(1), full_name: "Ada" }, { id: U(8), full_name: "ANDER" }], business_profiles: [{ workspace_id: W1, data: { profile: { name: "Bakker" } } }, { workspace_id: W2, data: { profile: { name: "ANDER" } } }], notification_preferences: [{ user_id: U(1), email: true }, { user_id: U(8), x: "ANDER" }], ai_usage: [{ user_id: U(8), workspace_id: W2, feature: "ANDER" }], audit_logs: [{ actor_id: U(1), event: "login" }, { actor_id: U(8), event: "ANDER" }], integration_connections: [{ workspace_id: W1, encrypted_credentials: "GEHEIM" }] };
  const [r] = await quiet(() => app(t).load("src/app/api/privacy/route.ts").GET());
  assert.equal(r.status, 200);
  const text = await r.text(), d = JSON.parse(text);
  assert.ok(!/ANDER|GEHEIM/.test(text));
  assert.deepEqual([d.profile.full_name, d.workspace.profile.name, d.memberships.length, d.activity[0].event], ["Ada", "Bakker", 1, "login"]);
});

test("sign-out, sign-in and workspace switch remove customer data from the browser tab", (t) => {
  const store = Object.create({ removeItem(k) { delete this[k]; } });
  Object.assign(store, { "mafix.reviews.all": "[]", "mafix.reviews.status": "{}", "other": "1" });
  const old = { s: Object.getOwnPropertyDescriptor(globalThis, "sessionStorage"), w: globalThis.window };
  Object.defineProperty(globalThis, "sessionStorage", { value: store, configurable: true, writable: true });
  globalThis.window = { dispatchEvent: () => true };
  t.after(() => { delete globalThis.sessionStorage; if (old.s) Object.defineProperty(globalThis, "sessionStorage", old.s); if (old.w === undefined) delete globalThis.window; else globalThis.window = old.w; });
  serverLoader({})("src/lib/connections-client.ts").invalidateConnections(false);
  assert.deepEqual(Object.keys(store), ["other"]);
  assert.match(fs.readFileSync("src/lib/auth-client.ts", "utf8"), /data\.redirect\)\{invalidateConnections\(\)/);
  assert.match(fs.readFileSync("src/app/(app)/account/team/page.tsx", "utf8"), /"\/api\/workspaces", \{ workspaceId[^\n]*invalidateConnections\(\)/);
});

test("robots.txt of a stranger: wildcards work as before and can never block the server", () => {
  const { parseRobots, robotsAllowed } = serverLoader({})("src/lib/seo/robots.ts");
  const ok = (rule, p) => robotsAllowed(parseRobots("User-agent: *\nDisallow: " + rule), p);
  for (const [rule, p, allowed] of [["/a", "/abc", false], ["/a$", "/abc", true], ["/a$", "/a", false], ["/*.pdf$", "/x/y.pdf", false], ["/*.pdf$", "/x/y.pdf?a", true], ["/*.pdf", "/x/y.pdf?a", false], ["/a*b*c", "/a-c-b", true], ["/a*b*c", "/a-b-c", false], ["*", "/x", false], ["/a*$", "/abc", false], ["/a*a$", "/a", true], ["/x.y", "/xzy", true]])
    assert.equal(ok(rule, p), allowed, rule + " " + p);
  const start = Date.now();
  ok("/" + "*a".repeat(5000) + "$", "/" + "a".repeat(8000) + "b");
  assert.ok(Date.now() - start < 1000);
});

test("e-mail and web pages of strangers can never keep the server busy", () => {
  const load = serverLoader({});
  const { htmlToText, stripQuoted, cleanMailText } = load("src/lib/inbox/core.ts");
  const { stripTags } = load("src/lib/strip-tags.ts");
  const start = Date.now();
  for (const part of ["<", "<script", "<script>", "<style><head>", "<!--", "<li", "<br ", "<a ", "&a", "> ", " ", "\t \n", "\n", "\n> x", "On a wrote ", "On ", "--", "Van: x\n"]) {
    const text = part.repeat(Math.ceil(1_000_000 / part.length));
    htmlToText(text);
    stripQuoted(cleanMailText(text));
    stripTags(text, { drop: ["script", "style"], replace: () => " " });
  }
  assert.ok(Date.now() - start < 20_000, "took " + (Date.now() - start) + " ms");
  // Still the same text as before for normal messages.
  assert.equal(htmlToText("<head><title>x</title></head><p>Hallo <b>Ada</b>,</p><!-- <p>weg</p> --><script>if(a<b)alert(1)</script>Tot  zo!<br/>&euro; 5 &amp; <li>1</li>3 < 4"), "Hallo Ada,\nTot zo!\n€ 5 & • 1\n3 < 4");
  assert.equal(htmlToText("<p>1 < 2 en 3 > 2</p><link rel=x>klaar"), "1 < 2 en 3 > 2\nklaar");
  assert.equal(stripQuoted("Ja graag\n\nOp ma 1 jan schreef Ada:\n> hoi"), "Ja graag");
  assert.equal(stripQuoted("> vraag 1\nantwoord\n> vraag 2\n\n> einde"), "> vraag 1\nantwoord");
});

test("page analysis has a hard stop, and every use on outside pages goes through it", async () => {
  const { timeLimited } = serverLoader({})("src/lib/server/time-limit.ts");
  const { websiteFacts } = serverLoader({})("src/lib/research/extract.ts");
  assert.equal(timeLimited(() => 3), 3);
  assert.throws(() => timeLimited(() => { throw new Error("eigen"); }), /eigen/);
  const start = Date.now();
  await quiet(() => assert.throws(() => timeLimited(() => websiteFacts("https://x.test", 200, "<script".repeat(200_000), 1), 300), /timeout/));
  assert.ok(Date.now() - start < 5000);
  for (const [f, call] of [["src/lib/server/seo.ts", /(.{18})parse(Page|Sitemap)\(/g], ["src/lib/server/research.ts", /(.{18})websiteFacts\(/g], ["src/app/api/brand/import/route.ts", /(.{18})extractFacts\(/g]])
    for (const m of fs.readFileSync(f, "utf8").matchAll(call)) assert.ok(m[1].endsWith("timeLimited(() => ") || /html: ""/.test(fs.readFileSync(f, "utf8").slice(m.index, m.index + 120)), f + ": " + m[0]);
});

// --------------------------------------------------- isolation matrix
test("isolation matrix: who may delete what, for every kind of visitor", async () => {
  const routes = [["contacts/sources", "contact_sources"], ["newsletter/forms", "newsletter_forms"], ["seo/sites", "seo_sites"], ["library/albums", "library_albums"]];
  const own = U(60), other = U(61);
  const tables = () => ({
    workspaces: [...workspaces(), { id: U(70), deleted_at: null, access_status: "pending" }],
    workspace_members: [member(U(1), W1, "OWNER"), member(U(2), W1, "ADMIN"), member(U(3), W1, "MEMBER"), member(U(8), W2, "OWNER"), member(U(7), U(70), "OWNER")],
    ...Object.fromEntries(routes.map(([, t]) => [t, [{ id: own, workspace_id: W1, system_key: null }, { id: other, workspace_id: W2, system_key: null }]])),
    subscriptions: [], account_applications: [], audit_logs: [], library_files: [],
  });
  const cases = [["owner", U(1), own, 200], ["admin", U(2), own, 200], ["employee", U(3), own, 403], ["owner, record of customer B", U(1), other, 404], ["owner of customer B", U(8), own, 404], ["removed member", U(4), own, 403], ["waiting for approval", U(7), own, 403], ["not signed in", null, own, 401]];
  for (const [route, table] of routes)
    for (const [who, user, id, status] of cases) {
      const t = tables();
      const [r] = await quiet(() => app(t, { user }).load("src/app/api/" + route + "/[id]/route.ts").DELETE(req("/api/" + route + "/" + id, "DELETE"), { params: Promise.resolve({ id }) }));
      assert.equal(r.status, status, route + ": " + who);
      assert.equal(t[table].length, status === 200 ? 1 : 2, route + ": " + who + " changed data");
    }
});

test("errors never show internal details", async () => {
  const { failure, HttpError } = app({}).load("src/lib/server/access.ts");
  const [r] = await quiet(() => failure(new Error('relation "public.profiles" password=geheim at /home/x.ts:3')));
  assert.equal(r.status, 503);
  assert.ok(!/relation|geheim|home/.test(await r.text()));
  const [known] = await quiet(() => failure(new HttpError(404, "Niet gevonden.")));
  assert.deepEqual([known.status, await known.json()], [404, { error: "Niet gevonden." }]);
});

test("attachments of customers: only plain images open in the browser, the rest downloads in a sandbox", async () => {
  const get = async (mimeType, name) => {
    const a = app({ workspaces: workspaces(), workspace_members: [member(U(1), W1, "OWNER")] }, { mocks: { [path.resolve("src/lib/server/inbox.ts")]: { attachment: async () => ({ data: Buffer.from("x"), mimeType, name }) } } });
    return (await quiet(() => a.load("src/app/api/inbox/attachments/[messageId]/[index]/route.ts").GET(req("/x", "GET"), { params: Promise.resolve({ messageId: U(5), index: "0" }) })))[0];
  };
  const html = await get("text/html", 'a"\r\nSet-Cookie: x=1.html'), svg = await get("image/svg+xml", "a.svg"), png = await get("image/png", "a.png");
  for (const r of [html, svg]) {
    assert.equal(r.headers.get("content-type"), "application/octet-stream");
    assert.match(r.headers.get("content-disposition"), /^attachment; filename="[\w.\- ]+"/);
  }
  assert.equal(html.headers.get("set-cookie"), null);
  assert.match(png.headers.get("content-disposition"), /^inline/);
  for (const r of [html, svg, png]) {
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.match(r.headers.get("content-security-policy"), /default-src 'none'; sandbox/);
  }
});

// --------------------------------------------------------- Telepizza rule
test("review replies stay approval-only by default: no permission, no public answer", () => {
  const s = fs.readFileSync("src/lib/server/automation.ts", "utf8");
  assert.match(s, /automation_permissions/);
  assert.match(s, /__since__/, "older reviews are never picked up");
});
