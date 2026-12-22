import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { memoryDb, serverLoader, testSession, verifiedFactor } from "./helpers/server-loader.mjs";

// Sign-in, two-step verification, reauthentication, limits and passwords.
// Only synthetic users; Supabase Auth is a stand-in.

const origin = "https://mafix.test";
const MIN = 60_000;
function app({ user = { id: "u1", email: "ada@voorbeeld.test" }, session, tables = {}, auth = {} } = {}) {
  const calls = [];
  const db = memoryDb(tables);
  const limits = [];
  db.rpc = async (name, args) => {
    if (name === "consume_rate_limit") {
      limits.push(args);
      return { data: !app.refuse?.(args.p_key), error: null };
    }
    return { data: null, error: null };
  };
  const track = (name, result) => async (...args) => (calls.push([name, ...args]), typeof result === "function" ? result(...args) : result);
  db.auth = {
    getUser: async () => ({ data: { user }, error: null }),
    getSession: async () => session || testSession(user?.id),
    signInWithPassword: track("signIn", { error: null }),
    signUp: track("signUp", { error: null }),
    resetPasswordForEmail: track("forgot", { error: null }),
    updateUser: track("updateUser", { error: null }),
    signOut: track("signOut", { error: null }),
    signInWithOAuth: track("oauth", { data: { url: "https://accounts.example.test" }, error: null }),
    mfa: { enroll: track("enroll", { data: { id: "00000000-0000-4000-8000-0000000000bb", totp: { qr_code: "data:image/svg+xml,x", secret: "SYNTHETIC" } }, error: null }), unenroll: track("unenroll", { error: null }), challengeAndVerify: track("verify", (a) => ({ error: a.code === "123456" ? null : { message: "no" } })) },
    ...auth,
  };
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-placeholder";
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    [path.resolve("src/lib/server/email.ts")]: { sendTemplate: track("mail", { sent: false }) },
    "next/headers": { cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) },
  });
  return { load, calls, limits, db, did: (n) => calls.filter((c) => c[0] === n).length };
}
const post = (url, body, headers = {}) => new Request(origin + url, { method: "POST", headers: { origin, "content-type": "application/json", "x-forwarded-for": "203.0.113.7", ...headers }, body: JSON.stringify(body) });
const auth = (a, action, body = {}, headers) => a.load("src/app/api/auth/[action]/route.ts").POST(post("/api/auth/" + action, body, headers), { params: Promise.resolve({ action }) });
const quiet = async (fn) => {
  const e = console.error, w = console.warn;
  console.error = console.warn = () => {};
  try { return await fn(); } finally { console.error = e; console.warn = w; }
};
test.beforeEach(() => { app.refuse = undefined; });

test("two-step verification is enforced on every signed-in route, not only at sign-in", async () => {
  const user = { id: "u1", email: "a@x.test", factors: [verifiedFactor] };
  const half = app({ user }).load("src/lib/server/access.ts");
  await assert.rejects(half.identity(), (e) => e.status === 403 && e.access === "mfa_required");
  await assert.rejects(half.workspace(), (e) => e.access === "mfa_required");
  assert.equal((await app({ user, session: testSession("u1", { aal: "aal2" }) }).load("src/lib/server/access.ts").identity()).user.id, "u1");
  // A pending factor does not lock anybody out.
  assert.equal((await app({ user: { ...user, factors: [{ ...verifiedFactor, status: "unverified" }] } }).load("src/lib/server/access.ts").identity()).user.id, "u1");
});

test("a session of somebody else, or an unreadable one, counts as the weakest session", async () => {
  const { sessionAssurance } = app().load("src/lib/session-assurance.ts");
  const db = (session) => ({ auth: { getSession: async () => session } });
  assert.deepEqual(await sessionAssurance(db(testSession("other", { aal: "aal2" })), "u1"), { aal2: false, signedInAt: null });
  assert.deepEqual(await sessionAssurance(db({ data: { session: { access_token: "garbage" } } }), "u1"), { aal2: false, signedInAt: null });
  assert.deepEqual(await sessionAssurance(db({ data: { session: null } }), "u1"), { aal2: false, signedInAt: null });
  // Refreshing a session is not signing in.
  assert.equal((await sessionAssurance(db(testSession("u1", { method: "token_refresh" })), "u1")).signedInAt, null);
});

test("password reset: needs a recent reset link or sign-in, and the code when two-step verification is on", async () => {
  const body = { password: "blauwe fiets op het dak" };
  const old = app({ session: testSession("u1", { signedInAgoMs: 60 * MIN }) });
  const r = await quiet(() => auth(old, "reset", body));
  assert.equal(r.status, 403);
  assert.equal((await r.json()).access, "reauth_required");
  assert.equal(old.did("updateUser"), 0);
  const mfa = app({ user: { id: "u1", factors: [verifiedFactor] } });
  assert.equal((await (await quiet(() => auth(mfa, "reset", body))).json()).access, "mfa_required");
  assert.equal(mfa.did("updateUser"), 0);
  const fresh = app({ session: testSession("u1", { method: "recovery", signedInAgoMs: MIN }) });
  assert.equal((await auth(fresh, "reset", body)).status, 200);
  assert.deepEqual([fresh.did("updateUser"), fresh.did("signOut"), fresh.did("mail")], [1, 1, 1]);
  assert.deepEqual(fresh.calls.find((c) => c[0] === "signOut")[1], { scope: "global" });
});

test("new passwords: long ones without rules, but nothing guessable or built from the person's own data", () => {
  const { passwordProblem } = app().load("src/lib/server/password-policy.ts");
  for (const good of ["blauwe fiets op het dak", "Vk8#qpLm2!xRtz", "correct horse battery staple", "ñandú über straße 42"]) assert.equal(passwordProblem(good, ["ada@voorbeeld.test", "Ada Jansen", "Bakkerij Zon"]), null, good);
  for (const bad of ["kort", "Welkom2026!!", "wachtwoord123", "W@chtw00rd123!", "aaaaaaaaaaaaaaa", "abcabcabcabcabc", "123456789012", "MafixMafix2026", "Bakkerij2026!", "AdaJansen12345", "x".repeat(129)]) assert.ok(passwordProblem(bad, ["ada@voorbeeld.test", "Ada Jansen", "Bakkerij Zon"]), bad);
});

test("leaked-password check: opt-in, sends only 5 characters of the hash, and never blocks when the service is down", async (t) => {
  const { assertNewPassword } = app().load("src/lib/server/password-policy.ts");
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; delete process.env.PASSWORD_BREACH_CHECK; });
  const { createHash } = await import("node:crypto");
  const pw = "blauwe fiets op het dak", sha = createHash("sha1").update(pw).digest("hex").toUpperCase();
  let urls = [];
  globalThis.fetch = async (u) => (urls.push(String(u)), new Response(sha.slice(5) + ":3\r\nABC:0"));
  await assertNewPassword(pw);
  assert.deepEqual(urls, [], "off by default");
  process.env.PASSWORD_BREACH_CHECK = "on";
  await assert.rejects(assertNewPassword(pw), (e) => e.status === 400 && /datalekken/.test(e.message));
  assert.equal(urls[0], "https://api.pwnedpasswords.com/range/" + sha.slice(0, 5));
  globalThis.fetch = async () => { throw new Error("down"); };
  await quiet(() => assertNewPassword(pw));
});

test("sign-in limits: per account, per address and global; one visitor cannot block Google sign-in for everybody", async () => {
  const a = app();
  await auth(a, "login", { email: "Ada@Voorbeeld.test", password: "x" });
  const keys = a.limits.map((l) => l.p_key.replace(/[0-9a-f]{32,}/, "#"));
  assert.deepEqual(keys, ["auth-ip:login:#", "auth:login:#", "auth-hour:login:#", "auth:global"]);
  assert.equal(a.limits[2].p_window, 3600);
  assert.ok(!JSON.stringify(a.limits).includes("203.0.113.7") && !JSON.stringify(a.limits).toLowerCase().includes("voorbeeld"), "no address or e-mail in the limiter");
  const g1 = app(), g2 = app();
  await auth(g1, "google", {}, { "x-forwarded-for": "203.0.113.7" });
  await auth(g2, "google", {}, { "x-forwarded-for": "198.51.100.9" });
  assert.notEqual(g1.limits[0].p_key, g2.limits[0].p_key);
  assert.ok(g1.limits.every((l) => !l.p_key.startsWith("auth:google:")), "no shared bucket without an account");
  // Refused: 429 with Retry-After, and Supabase Auth is not called.
  app.refuse = (k) => k.startsWith("auth-ip:");
  const r = app();
  const res = await quiet(() => auth(r, "login", { email: "a@x.test", password: "x" }));
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "60");
  assert.equal(r.did("signIn"), 0);
});

test("sign-in: unknown actions and other origins are refused before anything happens, errors do not reveal accounts", async () => {
  const a = app();
  assert.equal((await quiet(() => auth(a, "toString"))).status, 404);
  assert.equal((await quiet(() => auth(a, "login", { email: "a@x.test", password: "x" }, { origin: "https://evil.test" }))).status, 403);
  assert.equal(a.calls.length, 0);
  const wrong = app({ auth: { signInWithPassword: async () => ({ error: { message: "Invalid login credentials" } }) } });
  const unconfirmed = app({ auth: { signInWithPassword: async () => ({ error: { message: "Email not confirmed" } }) } });
  const [x, y] = await quiet(() => Promise.all([auth(wrong, "login", { email: "a@x.test", password: "x" }), auth(unconfirmed, "login", { email: "b@x.test", password: "x" })]));
  assert.deepEqual(await x.json(), await y.json());
});

test("client address: the trusted hop is used when configured, a faked header is not", (t) => {
  const { clientIp, ipBucket } = app().load("src/lib/server/client-ip.ts");
  t.after(() => delete process.env.TRUSTED_PROXY_HOPS);
  const h = (v) => new Headers({ "x-forwarded-for": v });
  assert.equal(clientIp(h("203.0.113.7, 10.0.0.1")), "203.0.113.7");
  process.env.TRUSTED_PROXY_HOPS = "1";
  assert.equal(clientIp(h("1.1.1.1, 203.0.113.7")), "203.0.113.7");
  process.env.TRUSTED_PROXY_HOPS = "2";
  assert.equal(clientIp(h("1.1.1.1, 203.0.113.7, 10.0.0.1")), "203.0.113.7");
  assert.equal(clientIp(h("not-an-ip")), "");
  assert.equal(ipBucket(new Headers()), "unknown");
  delete process.env.TRUSTED_PROXY_HOPS;
  assert.equal(ipBucket(h("2001:db8:1:2::1")), ipBucket(h("2001:db8:1:2:ffff::9")), "one IPv6 network counts once");
  assert.notEqual(ipBucket(h("2001:db8:1:2::1")), ipBucket(h("2001:db8:1:3::1")));
});

const mfa = (a, body) => a.load("src/app/api/account/mfa/route.ts").POST(post("/api/account/mfa", body));
test("setting up two-step verification: recent sign-in needed, an active factor cannot be replaced or removed with only a password", async () => {
  const staleApp = app({ session: testSession("u1", { signedInAgoMs: 60 * MIN }) });
  assert.equal((await (await quiet(() => mfa(staleApp, { action: "enroll" }))).json()).access, "reauth_required");
  assert.equal(staleApp.did("enroll"), 0);
  const fresh = app();
  const enrolled = await mfa(fresh, { action: "enroll" });
  assert.equal(enrolled.status, 200);
  assert.match(enrolled.headers.get("cache-control"), /no-store/);
  const half = app({ user: { id: "u1", factors: [verifiedFactor] } });
  for (const action of ["enroll", "remove"]) assert.equal((await quiet(() => mfa(half, { action }))).status, 403, action);
  assert.equal(half.did("enroll") + half.did("unenroll"), 0);
});

test("entering a code: only the active factor counts, guessing is limited, a wrong code gives nothing", async () => {
  const other = "00000000-0000-4000-8000-0000000000bb";
  const a = app({ user: { id: "u1", factors: [verifiedFactor, { id: other, status: "unverified" }] } });
  assert.equal((await mfa(a, { action: "verify", factorId: other, code: "123456" })).status, 200);
  assert.equal(a.calls.find((c) => c[0] === "verify")[1].factorId, verifiedFactor.id);
  assert.ok(a.limits.some((l) => l.p_key === "mfa:u1" && l.p_limit === 5) && a.limits.some((l) => l.p_key === "mfa-hour:u1" && l.p_window === 3600));
  assert.equal((await quiet(() => mfa(a, { action: "verify", code: "000000" }))).status, 400);
  assert.equal((await quiet(() => mfa(a, { action: "verify", code: "abc" }))).status, 400);
  const foreign = app();
  assert.equal((await quiet(() => mfa(foreign, { action: "verify", factorId: other, code: "123456" }))).status, 400, "a factor that is not yours");
});

test("staff cannot switch two-step verification off, customers can after a code", async () => {
  const user = { id: "u1", email: "a@x.test", factors: [verifiedFactor] }, session = testSession("u1", { aal: "aal2", method: "totp" });
  const staff = app({ user, session, tables: { platform_admins: [{ user_id: "u1" }], audit_logs: [] } });
  assert.equal((await quiet(() => mfa(staff, { action: "remove" }))).status, 403);
  assert.equal(staff.did("unenroll"), 0);
  const customer = app({ user, session, tables: { platform_admins: [], audit_logs: [] } });
  assert.equal((await mfa(customer, { action: "remove" })).status, 200);
  assert.equal(customer.did("unenroll"), 1);
});

test("sensitive admin actions also need a recent sign-in", async () => {
  const user = { id: "s", factors: [verifiedFactor] }, tables = { platform_admins: [{ user_id: "s" }] };
  const old = app({ user, tables, session: testSession("s", { aal: "aal2", signedInAgoMs: 3 * 60 * MIN }) }).load("src/lib/server/access.ts");
  assert.equal((await old.platformAdmin()).user.id, "s");
  await assert.rejects(old.platformAdmin({ sensitive: true }), (e) => e.access === "reauth_required");
});

test("after the code people only go to a page inside Mafix", () => {
  const { mfaNext, safeNext } = app().load("src/lib/security.ts");
  for (const v of [null, "https://evil.test", "//evil.test", "/\\evil.test", "/api/auth/logout", "/mfa?next=/mfa", "/login"]) assert.equal(mfaNext(v), "/dashboard", String(v));
  assert.equal(mfaNext("/beheer?x=1"), "/beheer?x=1");
  assert.equal(safeNext("/reset-password"), "/reset-password");
});

test("all admin routes use the one staff check", () => {
  const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir + "/" + e.name) : [dir + "/" + e.name]));
  for (const f of files("src/app/api/admin")) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\([^]*?(?=export async function|$)/g)) assert.match(m[0], /await (platformAdmin|guard)\(/, f + " " + m[1]);
  }
});

test("security log: sign-in, wrong codes and refused access are traceable, without personal data", async () => {
  const lines = [], w = console.warn, e = console.error;
  console.warn = (l) => lines.push(String(l));
  console.error = () => {};
  try {
    const body = { email: "ada@voorbeeld.test", password: "geheim-wachtwoord" };
    await auth(app({ auth: { signInWithPassword: async () => ({ data: { user: { id: "u1" } }, error: null }) } }), "login", body);
    await auth(app({ auth: { signInWithPassword: async () => ({ data: {}, error: { message: "no" } }) } }), "login", body);
    app.refuse = () => true;
    await auth(app(), "login", body);
    app.refuse = undefined;
    const member = app({ tables: { workspace_members: [{ user_id: "u1", workspace_id: "w1", role: "MEMBER" }], workspaces: [{ id: "w1", access_status: "approved", deleted_at: null }], platform_admins: [] } }).load("src/lib/server/access.ts");
    await member.workspace(["OWNER"]).catch(() => {});
    await member.platformAdmin().catch(() => {});
    const { securityLog } = app().load("src/lib/server/security-log.ts");
    securityLog("access_denied", { reason: 'x"}\n{"event":"sign_in"' });
  } finally { console.warn = w; console.error = e; }
  const rows = lines.map((l) => JSON.parse(l)).filter((r) => r.kind === "security");
  assert.deepEqual(rows.map((r) => [r.event, r.reason, r.user]), [["sign_in", undefined, "u1"], ["sign_in_failed", undefined, undefined], ["rate_limited", "auth-ip", undefined], ["access_denied", "role", "u1"], ["access_denied", "staff", "u1"], ["access_denied", undefined, undefined]]);
  assert.equal(rows[0].account, rows[1].account);
  assert.ok(rows.every((r) => Date.parse(r.at)));
  assert.ok(!/ada|voorbeeld|geheim|203\.0/.test(lines.join("")));
});
