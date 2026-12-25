// Nagebootste Supabase voor snelheids- en veiligheidstests: een lege lokale
// Postgres met de echte migraties, PostgREST en een kleine inlogdienst.
// Elke vraag krijgt een vaste wachttijd (WACHT_LOGIN, WACHT_DATA in ms), zoals
// gemeten op de echte omgeving. Alles staat op deze computer en is verzonnen.
//
//   POSTGREST=/pad/naar/postgrest node --experimental-strip-types tests/snelheid/achterkant.mjs
import { createHmac, generateKeyPairSync, sign, verify } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, chmodSync, chownSync } from "node:fs";
import { request, createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { vullen } from "./vulling.ts";

const POORT = Number(process.env.POORT || 5490), PG = POORT + 1, REST = POORT + 2;
const wacht = { login: Number(process.env.WACHT_LOGIN ?? 80), data: Number(process.env.WACHT_DATA ?? 70) };
const map = process.env.MAP || "/var/tmp/mafix-testdb";
const bin = process.env.PGBIN || "/usr/lib/postgresql/16/bin";
const wortel = new URL("../../", import.meta.url).pathname;
export const URL_BASIS = `http://127.0.0.1:${POORT}`;

// ---------- Postgres ----------
const root = process.getuid?.() === 0;
const pg = (cmd, args) => (root ? execFileSync("runuser", ["-u", "postgres", "--", `${bin}/${cmd}`, ...args], { stdio: "pipe" }) : execFileSync(`${bin}/${cmd}`, args, { stdio: "pipe" }));
try { pg("pg_ctl", ["-D", map, "-m", "immediate", "stop"]); } catch { /* draaide niet */ }
rmSync(map, { recursive: true, force: true });
mkdirSync(map, { recursive: true });
chmodSync(map, 0o700);
if (root) chownSync(map, Number(execFileSync("id", ["-u", "postgres"])), Number(execFileSync("id", ["-g", "postgres"])));
pg("initdb", ["-D", map, "-A", "trust", "-U", "postgres", "--no-sync"]);
pg("pg_ctl", ["-D", map, "-w", "-l", `${map}/log`, "-o", `-p ${PG} -k ${map} -c listen_addresses=127.0.0.1 -c fsync=off`, "start"]);
const psql = (sql) => execFileSync("psql", ["-q", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(PG), "-U", "postgres", "-d", "postgres", "-f", "-"], { input: sql, stdio: ["pipe", "ignore", "pipe"], maxBuffer: 1e8 });
psql(readFileSync(new URL("./basis.sql", import.meta.url), "utf8"));
for (const f of readdirSync(`${wortel}supabase/migrations`).sort()) psql(readFileSync(`${wortel}supabase/migrations/${f}`, "utf8"));
psql(vullen());

// ---------- Sleutels en sessies ----------
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-1", alg: "ES256", use: "sig", key_ops: ["verify"] };
const geheim = randomBytes(32);
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const es = (payload, kid = jwk.kid) => { const s = b64({ alg: "ES256", typ: "JWT", kid }) + "." + b64(payload); return s + "." + sign("sha256", Buffer.from(s), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url"); };
const hs = (payload) => { const s = b64({ alg: "HS256", typ: "JWT", kid: "hs" }) + "." + b64(payload); return s + "." + createHmac("sha256", geheim).update(s).digest("base64url"); };
const nu = () => Math.floor(Date.now() / 1000);
const service = hs({ role: "service_role", exp: nu() + 864000 });
const sessies = new Map(); // refresh_token -> { user, id }
const ingetrokken = new Set();
const gebruikers = new Map([["een", { id: "00000000-0000-4000-8000-0000000000a1", email: "giovanni@voorbeeld.test" }], ["twee", { id: "00000000-0000-4000-8000-0000000000b2", email: "roos@voorbeeld.test" }]]);
const volledig = (g) => ({ id: g.id, aud: "authenticated", role: "authenticated", email: g.email, email_confirmed_at: "2026-10-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-10-01T00:00:00Z" });
function sessie(g, duur = 3600, id = crypto.randomUUID(), kid = undefined) {
  const refresh = randomBytes(9).toString("base64url");
  sessies.set(refresh, { g, id });
  const exp = nu() + duur;
  return { access_token: es({ iss: URL_BASIS + "/auth/v1", sub: g.id, aud: "authenticated", exp, iat: nu(), email: g.email, role: "authenticated", aal: "aal1", session_id: id, is_anonymous: false, app_metadata: {}, user_metadata: {}, amr: [{ method: "password", timestamp: nu() }] }, kid), token_type: "bearer", expires_in: duur, expires_at: exp, refresh_token: refresh, user: volledig(g) };
}

// ---------- PostgREST ----------
writeFileSync(`${map}/../mafix-postgrest.conf`, `db-uri = "postgres://authenticator:test@127.0.0.1:${PG}/postgres"\ndb-schemas = "public"\ndb-anon-role = "anon"\ndb-pool = 30\nserver-port = ${REST}\nserver-host = "127.0.0.1"\nlog-level = "crit"\njwt-secret = ${JSON.stringify(JSON.stringify({ keys: [jwk, { kty: "oct", k: geheim.toString("base64url"), kid: "hs", alg: "HS256" }] }))}\n`);
const rest = spawn(process.env.POSTGREST || "postgrest", [`${map}/../mafix-postgrest.conf`], { stdio: ["ignore", "ignore", "inherit"] });

// ---------- Poort voor de app ----------
let teller = [];
const slaap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const server = createServer(async (req, res) => {
  const u = new URL(req.url, URL_BASIS);
  const json = (status, d) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(d)); };
  const inhoud = await new Promise((ok) => { const d = []; req.on("data", (c) => d.push(c)); req.on("end", () => ok(Buffer.concat(d))); });
  // Alleen voor de tests: sessie maken, intrekken, sql uitvoeren, tellen.
  if (u.pathname.startsWith("/test/")) {
    const q = u.searchParams;
    if (u.pathname === "/test/sessie") return json(200, sessie(gebruikers.get(q.get("wie") || "een"), Number(q.get("duur") || 3600), undefined, q.get("sleutel") || undefined));
    if (u.pathname === "/test/intrekken") { ingetrokken.add(q.get("sessie")); return json(200, {}); }
    if (u.pathname === "/test/sql") { psql(inhoud.toString()); return json(200, {}); }
    if (u.pathname === "/test/wacht") { Object.assign(wacht, JSON.parse(inhoud.toString())); return json(200, wacht); }
    if (u.pathname === "/test/teller") { const t = teller; teller = []; return json(200, t); }
    return json(200, { url: URL_BASIS, service });
  }
  const begin = Date.now();
  res.on("finish", () => teller.push({ t: begin, ms: Date.now() - begin, wat: req.method + " " + u.pathname, status: res.statusCode }));
  if (u.pathname.startsWith("/auth/v1/")) {
    await slaap(wacht.login);
    if (u.pathname === "/auth/v1/.well-known/jwks.json") return json(200, { keys: [jwk] });
    if (u.pathname === "/auth/v1/token") {
      const { refresh_token, email } = JSON.parse(inhoud.toString() || "{}");
      if (u.searchParams.get("grant_type") === "password") { const g = [...gebruikers.values()].find((x) => x.email === email); return g ? json(200, sessie(g)) : json(400, { code: "invalid_credentials", message: "Invalid login credentials" }); }
      const s = sessies.get(refresh_token);
      if (!s || ingetrokken.has(s.id)) return json(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" });
      return json(200, sessie(s.g, 3600, s.id));
    }
    // Net als de echte dienst: een bewijs met een verkeerde handtekening telt niet.
    const claims = (() => {
      try {
        const [kop, inh, hand] = (req.headers.authorization || "").split(" ")[1].split(".");
        return verify("sha256", Buffer.from(kop + "." + inh), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(hand, "base64url")) ? JSON.parse(Buffer.from(inh, "base64url")) : null;
      } catch { return null; }
    })();
    if (!claims || claims.exp < nu()) return json(401, { code: "bad_jwt", message: "invalid JWT" });
    if (u.pathname === "/auth/v1/logout") { ingetrokken.add(claims.session_id); res.writeHead(204); return res.end(); }
    if (ingetrokken.has(claims.session_id)) return json(403, { code: "session_not_found", message: "Session from session_id claim in JWT does not exist" });
    if (u.pathname === "/auth/v1/user") return json(200, volledig([...gebruikers.values()].find((g) => g.id === claims.sub)));
    return json(404, {});
  }
  if (u.pathname.startsWith("/rest/v1/")) {
    await slaap(wacht.data);
    const headers = { ...req.headers, host: `127.0.0.1:${REST}` };
    if (!/^Bearer ey/.test(headers.authorization || "")) delete headers.authorization;
    const door = request({ host: "127.0.0.1", port: REST, method: req.method, path: u.pathname.slice(8) + u.search, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    door.on("error", () => json(502, {}));
    return door.end(inhoud);
  }
  if (u.pathname.startsWith("/storage/v1/object/sign/")) { await slaap(wacht.data); const p = JSON.parse(inhoud.toString() || "{}").paths; return json(200, p ? p.map((path) => ({ path, error: null, signedURL: "/object/test/" + path })) : { signedURL: "/object/test/x" }); }
  json(404, {});
});
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${REST}/`)).ok) break; } catch { /* start nog op */ } await slaap(100); }
server.keepAliveTimeout = 60_000;
server.listen(POORT, "127.0.0.1", () => console.log("achterkant klaar", URL_BASIS, wacht));
const stop = () => { rest.kill(); try { pg("pg_ctl", ["-D", map, "-m", "immediate", "stop"]); } catch { /* al weg */ } process.exit(0); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
