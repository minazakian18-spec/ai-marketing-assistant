import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Database authorization tests: real PostgreSQL, the real migrations and only
// made-up users and workspaces. Run with `npm run test:db`. Needs psql and
// TEST_DATABASE_URL (a role that may create databases on a LOCAL server); a
// remote address is refused, so this can never touch production.

const base = process.env.TEST_DATABASE_URL || "";
if (!base) throw new Error("Set TEST_DATABASE_URL to a local PostgreSQL server, e.g. postgres://user:pass@127.0.0.1:5432/postgres");
const url = new URL(base);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("TEST_DATABASE_URL must be a local server");

const at = (name) => Object.assign(new URL(base), { pathname: "/" + name }).toString();
const psql = (db, args, input) => execFileSync("psql", [at(db), "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const MIGRATIONS = "supabase/migrations";
const PENDING = "supabase/pending-approval";
const LEAST = PENDING + "/20261222090000_least_privilege.sql";
const CONTROLS = PENDING + "/20261222091000_emergency_controls.sql";
// Not applied in production on 22 December 2026 (read from the catalogue).
const MISSING_IN_PRODUCTION = ["202610160001_seo_tasks.sql", "202610170001_agent_actions_projects.sql", "202610230002_business_profiles_server_writes.sql"];

const DB = { repo: "mafix_test_repo", prod: "mafix_test_prod" };
const files = () => fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
function create(name, skip = []) {
  psql("postgres", ["-c", `drop database if exists ${name}`]);
  psql("postgres", ["-c", `create database ${name}`]);
  psql(name, ["-f", "tests/db/supabase-stub.sql"]);
  for (const f of files().filter((f) => !skip.includes(f))) psql(name, ["-1", "-f", path.join(MIGRATIONS, f)]);
}

const U = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const ownerA = U(1), memberA = U(2), ownerB = U(3), removed = U(4), pendingOwner = U(5), adminA = U(6), mfaUser = U(7);
const W = {};
function seed(db) {
  for (const [id, name] of [[ownerA, "A"], [memberA, "x2"], [ownerB, "B"], [removed, "x4"], [pendingOwner, "P"], [adminA, "x6"], [mfaUser, "M"]])
    psql(db, ["-c", `insert into auth.users(id,email,raw_user_meta_data) values('${id}','${name.toLowerCase()}@example.test','{"business_name":"Test ${name}"}')`]);
  const ws = (u) => psql(db, ["-c", `select workspace_id from public.workspace_members where user_id='${u}' order by created_at limit 1`]);
  Object.assign(W, { A: ws(ownerA), B: ws(ownerB), P: ws(pendingOwner), M: ws(mfaUser) });
  psql(db, ["-c", `
    update public.workspaces set access_status='approved', admin_note='internal note' where id in ('${W.A}','${W.B}','${W.M}');
    insert into public.workspace_members(workspace_id,user_id,role) values('${W.A}','${memberA}','MEMBER'),('${W.A}','${adminA}','ADMIN');
    insert into public.workspace_members(workspace_id,user_id,role) values('${W.A}','${removed}','MEMBER');
    delete from public.workspace_members where workspace_id='${W.A}' and user_id='${removed}';
    update public.business_profiles set data='{"secret":"A"}' where workspace_id='${W.A}';
    update public.business_profiles set data='{"secret":"B"}' where workspace_id='${W.B}';
    insert into public.notifications(workspace_id,recipient_id,event_type,title,body) values('${W.A}','${ownerA}','new_review','t','b');
    insert into auth.mfa_factors(user_id,status) values('${mfaUser}','verified');`]);
}
/** Runs SQL the way PostgREST does for a browser: as anon or as a signed-in user. */
function as(db, user, sql, aal = "aal1") {
  const role = user ? "authenticated" : "anon";
  const claims = user ? JSON.stringify({ sub: user, aal }) : "{}";
  try {
    return { ok: true, out: psql(db, ["-c", `begin; set local role ${role}; set local "request.jwt.claim.sub"='${user || ""}'; set local "request.jwt.claims"='${claims}'; ${sql}; commit;`]) };
  } catch (e) {
    return { ok: false, out: String(e.stderr || e.message) };
  }
}
const denied = (r, what) => assert.ok(!r.ok && /permission denied|row-level security/.test(r.out), `${what} should be refused, got: ${r.ok ? "allowed " + r.out : r.out}`);

before(() => {
  create(DB.repo);
  psql(DB.repo, ["-f", LEAST]);
  psql(DB.repo, ["-f", CONTROLS]);
  seed(DB.repo);
  create(DB.prod, MISSING_IN_PRODUCTION);
});
after(() => {
  for (const name of Object.values(DB)) psql("postgres", ["-c", `drop database if exists ${name}`]);
});

const TABLES = ["profiles", "workspaces", "workspace_members", "business_profiles", "notifications", "notification_preferences"];

test("every public table has row level security", () => {
  assert.equal(psql(DB.repo, ["-c", "select string_agg(relname::text, ',') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind in ('r','p') and not relrowsecurity"]), "");
});

test("anon has no rights on any table or sequence", () => {
  assert.equal(psql(DB.repo, ["-c", "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(c.relacl) x where n.nspname='public' and x.grantee=(select oid from pg_roles where rolname='anon')"]), "0");
  for (const t of [...TABLES, "ai_usage", "integration_connections", "inbox_messages"]) denied(as(DB.repo, null, `select 1 from public.${t}`), "anon select " + t);
});

test("authenticated only has rights on the six tables the app reads with a user session", () => {
  const got = psql(DB.repo, ["-c", "select distinct c.relname::text from pg_class c join pg_namespace n on n.oid=c.relnamespace left join pg_attribute a on a.attrelid=c.oid cross join lateral (select * from aclexplode(c.relacl) union all select * from aclexplode(a.attacl)) x where n.nspname='public' and x.grantee=(select oid from pg_roles where rolname='authenticated') order by 1"]).split("\n");
  assert.deepEqual(got.sort(), [...TABLES].sort());
});

test("nobody in a browser may truncate, and no owner may bypass the server for workspace data", () => {
  for (const t of TABLES) denied(as(DB.repo, ownerA, `truncate public.${t} cascade`), "truncate " + t);
  denied(as(DB.repo, ownerA, `update public.business_profiles set data='{}' where workspace_id='${W.A}'`), "owner writes workspace data directly");
  denied(as(DB.repo, ownerA, `delete from public.business_profiles where workspace_id='${W.A}'`), "owner deletes workspace data directly");
});

test("security definer functions: only the RLS helpers are callable from a browser, all with an empty search_path", () => {
  const rows = psql(DB.repo, ["-c", "select p.proname::text||':'||has_function_privilege('authenticated',p.oid,'execute')||':'||has_function_privilege('anon',p.oid,'execute')||':'||coalesce(array_to_string(p.proconfig,','),'none') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef order by 1"]).split("\n").map((r) => r.split(":"));
  assert.deepEqual(rows.filter((r) => r[1] === "true").map((r) => r[0]).sort(), ["member_role", "session_mfa_ok", "workspace_approved"]);
  assert.deepEqual(rows.filter((r) => r[2] === "true"), []);
  for (const r of rows) assert.equal(r[3], 'search_path=""', r[0]);
});

test("workspace isolation: an owner reads A and never B, by any id", () => {
  assert.equal(as(DB.repo, ownerA, "select data->>'secret' from public.business_profiles").out, "A");
  assert.equal(as(DB.repo, ownerA, `select count(*) from public.business_profiles where workspace_id='${W.B}'`).out, "0");
  assert.equal(as(DB.repo, ownerA, `select count(*) from public.workspaces where id='${W.B}'`).out, "0");
  assert.equal(as(DB.repo, ownerB, `select count(*) from public.workspace_members where workspace_id='${W.A}'`).out, "0");
});

test("members read their workspace, a removed member reads nothing of it", () => {
  assert.equal(as(DB.repo, memberA, `select data->>'secret' from public.business_profiles where workspace_id='${W.A}'`).out, "A");
  assert.equal(as(DB.repo, removed, `select count(*) from public.business_profiles where workspace_id='${W.A}'`).out, "0");
  assert.equal(as(DB.repo, removed, `select count(*) from public.workspaces where id='${W.A}'`).out, "0");
});

test("nobody can give themselves a role, a membership or approval", () => {
  for (const u of [ownerA, adminA, memberA]) {
    denied(as(DB.repo, u, `insert into public.workspace_members(workspace_id,user_id,role) values('${W.B}','${u}','OWNER')`), "join another workspace");
    denied(as(DB.repo, u, `update public.workspace_members set role='OWNER' where user_id='${u}'`), "raise own role");
    denied(as(DB.repo, u, `update public.workspaces set access_status='approved'`), "approve own workspace");
    denied(as(DB.repo, u, `insert into public.platform_admins(user_id) values('${u}')`), "become platform admin");
    denied(as(DB.repo, u, "select * from public.platform_admins"), "read platform admins");
  }
});

test("staff-only columns and secret tables are not readable by customers", () => {
  denied(as(DB.repo, ownerA, "select admin_note from public.workspaces"), "admin_note");
  denied(as(DB.repo, ownerA, "select monthly_price_cents from public.workspaces"), "monthly_price_cents");
  denied(as(DB.repo, ownerA, "select * from public.workspaces"), "all workspace columns");
  for (const t of ["integration_connections", "oauth_states", "workspace_invites", "audit_logs", "subscriptions", "emergency_controls", "inbox_messages", "newsletter_subscribers", "ai_usage"]) denied(as(DB.repo, ownerA, `select 1 from public.${t}`), t);
});

test("a pending workspace is visible as pending, but its content is not readable", () => {
  assert.equal(as(DB.repo, pendingOwner, `select access_status from public.workspaces where id='${W.P}' and deleted_at is null`).out, "pending");
  assert.equal(as(DB.repo, pendingOwner, "select count(*) from public.business_profiles").out, "0");
});

test("two-step verification counts for direct access: aal1 reads nothing, aal2 does", () => {
  assert.equal(as(DB.repo, mfaUser, "select count(*) from public.business_profiles").out, "0");
  assert.equal(as(DB.repo, mfaUser, "select count(*) from public.profiles").out, "0");
  assert.equal(as(DB.repo, mfaUser, "select count(*) from public.business_profiles", "aal2").out, "1");
});

test("everything the app does with a user session still works", () => {
  const ok = (sql, expected) => {
    const r = as(DB.repo, ownerA, sql);
    assert.ok(r.ok, r.out);
    if (expected !== undefined) assert.equal(r.out, expected);
  };
  ok(`select role from public.workspace_members where user_id='${ownerA}'`, "OWNER");
  ok(`select name from public.workspaces where id='${W.A}' and deleted_at is null`, "Test A");
  ok(`select count(*) from public.profiles where id='${ownerA}'`, "1");
  ok(`update public.profiles set first_name='Test', phone='1' where id='${ownerA}' returning first_name`, "Test");
  ok("select title from public.notifications", "t");
  ok("update public.notifications set read_at=now() returning title", "t");
  const pref = `insert into public.notification_preferences(workspace_id,user_id,event_type,channel,enabled) values('${W.A}','${ownerA}','new_review','EMAIL',true) on conflict (workspace_id,user_id,event_type,channel) do update set enabled=excluded.enabled returning enabled`;
  ok(pref, "t");
  ok(pref, "t");
  denied(as(DB.repo, ownerA, "update public.notifications set title='x'"), "rewrite a notification");
  assert.equal(as(DB.repo, ownerA, `update public.profiles set first_name='x' where id='${ownerB}' returning 1`).out, "");
});

test("invitations: single use, right e-mail only, expired ones refused", () => {
  const call = (hash, user, mail) => {
    try {
      psql(DB.repo, ["-c", `select public.accept_invitation('${hash}','${user}','${mail}')`]);
      return true;
    } catch {
      return false;
    }
  };
  psql(DB.repo, ["-c", `insert into public.workspace_invites(workspace_id,email,role,token_hash,expires_at) values('${W.A}','b@example.test','MEMBER','h1',now()+interval '1 day'),('${W.A}','b@example.test','MEMBER','h2',now()-interval '1 minute')`]);
  assert.equal(call("h1", removed, "x4@example.test"), false);
  assert.equal(call("h2", ownerB, "b@example.test"), false);
  assert.equal(call("h1", ownerB, "b@example.test"), true);
  assert.equal(call("h1", ownerB, "b@example.test"), false);
  assert.throws(() => psql(DB.repo, ["-c", `insert into public.workspace_invites(workspace_id,email,role,token_hash,expires_at) values('${W.A}','z@example.test','OWNER','h3',now())`]), /check constraint/);
});

test("new tables start without browser rights", () => {
  psql(DB.repo, ["-c", "create table public.later(id int)"]);
  denied(as(DB.repo, ownerA, "select * from public.later"), "new table");
  psql(DB.repo, ["-c", "drop table public.later"]);
});

test("purge_technical_records removes only expired technical rows", () => {
  psql(DB.repo, ["-c", "insert into public.rate_limits(key,count,started_at) values('old',1,now()-interval '2 days'),('new',1,now())"]);
  assert.equal(JSON.parse(psql(DB.repo, ["-c", "select public.purge_technical_records()"])).rate_limits, 1);
  assert.equal(psql(DB.repo, ["-c", "select key from public.rate_limits"]), "new");
});

test("production state: the migration closes the known gaps, the late migrations still apply, and it can run twice", () => {
  // Before: the gaps that production has today are reproduced here.
  assert.equal(psql(DB.prod, ["-c", "select has_table_privilege('anon','public.workspaces','truncate')"]), "t");
  assert.equal(psql(DB.prod, ["-c", "select count(*) from pg_policies where policyname='business_write'"]), "1");
  for (const f of MISSING_IN_PRODUCTION) psql(DB.prod, ["-1", "-f", path.join(MIGRATIONS, f)]);
  psql(DB.prod, ["-f", LEAST]);
  psql(DB.prod, ["-f", LEAST]);
  psql(DB.prod, ["-f", CONTROLS]);
  assert.equal(psql(DB.prod, ["-c", "select has_table_privilege('anon','public.workspaces','truncate')"]), "f");
  assert.equal(psql(DB.prod, ["-c", "select count(*) from pg_policies where policyname='business_write'"]), "0");
});

test("rollback restores the previous rights and can be followed by the migration again", () => {
  psql(DB.prod, ["-f", PENDING + "/rollback/20261222091000_emergency_controls.sql"]);
  psql(DB.prod, ["-f", PENDING + "/rollback/20261222090000_least_privilege.sql"]);
  assert.equal(psql(DB.prod, ["-c", "select has_table_privilege('authenticated','public.workspaces','select')"]), "t");
  assert.equal(psql(DB.prod, ["-c", "select has_table_privilege('authenticated','public.inbox_messages','select')"]), "t");
  assert.equal(psql(DB.prod, ["-c", "select count(*) from pg_policies where policyname='business_write'"]), "1");
  assert.equal(psql(DB.prod, ["-c", "select has_table_privilege('authenticated','public.workspaces','update')"]), "f");
  psql(DB.prod, ["-f", LEAST]);
  assert.equal(psql(DB.prod, ["-c", "select count(*) from pg_policies where policyname='business_write'"]), "0");
});
