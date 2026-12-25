import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";
import { IMAGE_MARK, isLargeImage, mapStrings, marksOutsideProfile, packImages, unpackImages } from "../src/lib/workspace-images.ts";

// 1. Antwoorden die een tabblad onthoudt (src/lib/api-cache.ts): nooit van een
//    ander, nooit na uitloggen, nooit de oude versie na opslaan.
// 2. Merkfoto's reizen apart (src/lib/workspace-images.ts en /api/workspace).
// 3. De toegang wordt sneller, niet losser, gecontroleerd (src/lib/server/access.ts).

const json = (body, { status = 200, owner = "een" } = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "x-mafix-owner": owner } });
let n = 0;
/** Een vers tabblad met een nagebootste server. */
async function tab(answer) {
  const store = new Map(), events = new EventTarget(), calls = [];
  const w = {
    reloads: 0,
    location: { href: "https://mafix.test/dashboard", origin: "https://mafix.test", reload: () => w.reloads++ },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    sessionStorage: {},
    addEventListener: events.addEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
    fetch: async (url, init) => (calls.push([(init?.method || "GET"), String(url)]), answer(String(url), init)),
  };
  globalThis.window = w;
  globalThis.fetch = (...a) => w.fetch(...a);
  const cache = await import("../src/lib/api-cache.ts?tab=" + ++n);
  return { w, calls, cache, store, events };
}
const soon = () => new Promise((r) => setTimeout(r, 10));

test("een antwoord blijft bekend voor de volgende keer, maar de server wordt altijd opnieuw gevraagd", async () => {
  let count = 0;
  const { cache, calls } = await tab(() => json({ n: ++count }));
  assert.equal(cache.lastAnswer("/api/inbox"), undefined);
  assert.deepEqual(await (await cache.apiFetch("/api/inbox")).json(), { n: 1 });
  assert.deepEqual(cache.lastAnswer("/api/inbox"), { n: 1 });
  assert.deepEqual(await (await cache.apiFetch("/api/inbox")).json(), { n: 2 });
  assert.equal(calls.length, 2);
});

test("vooraf ophalen: één verzoek, één keer gebruikt", async () => {
  const { cache, calls } = await tab(() => json({ ok: true }));
  cache.warm(["/api/insights"]);
  cache.warm(["/api/insights"]);
  assert.deepEqual(await (await cache.apiFetch("/api/insights")).json(), { ok: true });
  assert.equal(calls.length, 1);
  await cache.apiFetch("/api/insights");
  assert.equal(calls.length, 2);
});

test("een antwoord voor een ander maakt alles leeg en herlaadt, en wordt nooit getoond", async () => {
  let owner = "een";
  const { cache, w } = await tab(() => json({ van: owner }, { owner }));
  await cache.apiFetch("/api/inbox");
  owner = "twee";
  let shown = false;
  void cache.apiFetch("/api/contacts").then(() => (shown = true));
  await soon();
  assert.equal(shown, false);
  assert.equal(w.reloads, 1);
  assert.equal(cache.lastAnswer("/api/inbox"), undefined);
  assert.equal(cache.lastAnswer("/api/contacts"), undefined);
});

test("uitloggen of wisselen van werkruimte: alles weg, ook in andere tabbladen, ook wat nog onderweg was", async () => {
  let release;
  const { cache, w, events, store } = await tab((url) => (url === "/api/slow" ? new Promise((r) => (release = () => r(json({ oud: true })))) : json({ ok: 1 })));
  cache.watchApi();
  await cache.apiFetch("/api/inbox");
  const slow = cache.apiFetch("/api/slow");
  cache.sessionChanged();
  release();
  await slow;
  assert.equal(cache.lastAnswer("/api/inbox"), undefined);
  assert.equal(cache.lastAnswer("/api/slow"), undefined);
  assert.equal(store.get("mafix:owner"), "", "andere tabbladen krijgen een seintje");
  // Hetzelfde seintje, ontvangen in dit tabblad.
  await cache.apiFetch("/api/inbox");
  events.dispatchEvent(Object.assign(new Event("storage"), { key: "mafix:owner", newValue: "iemand anders" }));
  assert.equal(cache.lastAnswer("/api/inbox"), undefined);
  assert.equal(w.reloads, 1);
});

for (const [name, status, body] of [["sessie verlopen", 401, {}], ["toegang ingetrokken", 403, { access: "none" }]])
  test(name + ": alle bekende gegevens weg en de app krijgt het te horen", async () => {
    let ok = true;
    const { cache, w } = await tab(() => (ok ? json({ ok: 1 }) : json(body, { status })));
    let told;
    w.addEventListener(cache.ACCESS_EVENT, (e) => (told = e.detail));
    await cache.apiFetch("/api/inbox");
    ok = false;
    await cache.apiFetch("/api/seo/sites");
    assert.equal(cache.lastAnswer("/api/inbox"), undefined);
    assert.equal(told, status);
  });

test("een storing gooit bekende gegevens niet weg; een geweigerd adres wel", async () => {
  let status = 200;
  const { cache } = await tab(() => json({ ok: 1 }, { status }));
  await cache.apiFetch("/api/inbox");
  status = 503;
  await cache.apiFetch("/api/inbox");
  assert.deepEqual(cache.lastAnswer("/api/inbox"), { ok: 1 });
  status = 403;
  await cache.apiFetch("/api/inbox");
  assert.equal(cache.lastAnswer("/api/inbox"), undefined);
});

test("na opslaan staat de oude versie er niet meer, ook niet als die nog onderweg was", async () => {
  let release;
  const { cache } = await tab((url, init) => (init?.method === "POST" ? json({}) : url === "/api/calendar/events" ? new Promise((r) => (release = () => r(json({ oud: 1 })))) : json({ ok: 1 })));
  cache.watchApi();
  await cache.apiFetch("/api/calendar");
  await cache.apiFetch("/api/plan");
  const late = cache.apiFetch("/api/calendar/events");
  await fetch("/api/calendar/events", { method: "POST" });
  release();
  await late;
  assert.equal(cache.lastAnswer("/api/calendar"), undefined);
  assert.equal(cache.lastAnswer("/api/calendar/events"), undefined);
  assert.deepEqual(cache.lastAnswer("/api/plan"), { ok: 1 });
  assert.equal(cache.isFresh("/api/plan", 60_000), false, "wel opnieuw vragen");
  await fetch("/api/integrations/meta/disconnect", { method: "POST" });
  assert.equal(cache.lastAnswer("/api/plan"), undefined, "een koppeling kan alles raken");
});

// ---------- Foto's ----------
const photo = (c) => "data:image/jpeg;base64,/9j/" + c.repeat(50_000);
const print = (s) => createHash("sha256").update(s).digest("hex");

test("foto's worden een kort merkje en komen precies zo terug", () => {
  const doc = { profile: { name: "Zaak", logo: "data:image/png;base64,AAAA", media: [photo("A"), photo("B")] }, posts: [{ id: "p", media: [photo("A")] }] };
  const { data, images } = packImages(doc, print);
  assert.ok(JSON.stringify(data).length < 1000);
  assert.equal(data.profile.logo, doc.profile.logo, "een klein logo blijft staan");
  assert.equal(Object.keys(images).length, 2);
  assert.ok(Object.keys(images).every((m) => IMAGE_MARK.test(m)));
  assert.equal(marksOutsideProfile(data), true);
  assert.equal(marksOutsideProfile({ ...data, posts: [] }), false);
  assert.deepEqual(unpackImages(data, images), { data: doc, missing: [] });
  assert.equal(unpackImages(data, {}).missing.length, 3);
  assert.equal(unpackImages({ a: "beeld:" + "0".repeat(64) }, {}).missing.length, 1);
  const same = { a: ["x"], b: { c: 1 } };
  assert.equal(mapStrings(same, (s) => s), same, "niets veranderd: hetzelfde object");
  assert.equal(isLargeImage("data:text/html," + "x".repeat(50_000)), false);
});

const origin = "https://mafix.test";
function server(t, { claims } = {}) {
  for (const l of ["error", "info", "warn"]) t.mock.method(console, l, () => {});
  const tables = {
    workspaces: [{ id: "wA", name: "A", access_status: "approved", deleted_at: null }, { id: "wB", name: "B", access_status: "approved", deleted_at: null }],
    workspace_members: [{ user_id: "uA", workspace_id: "wA", role: "OWNER", access_status: "approved" }, { user_id: "uB", workspace_id: "wB", role: "OWNER", access_status: "approved" }],
    business_profiles: [
      { workspace_id: "wA", version: 1, data: { profile: { name: "A", media: [photo("A")] }, posts: [] } },
      { workspace_id: "wB", version: 1, data: { profile: { name: "B", media: [photo("B")] }, posts: [] } },
    ],
    profiles: [{ id: "uA" }, { id: "uB" }],
    subscriptions: [], newsletter_subscribers: [], newsletter_suppressions: [], platform_admins: [],
  };
  const state = { user: "uA" };
  const db = memoryDb(tables);
  db.auth = {
    getUser: async () => (state.user ? { data: { user: { id: state.user, email: "x@x.test" } }, error: null } : { data: { user: null }, error: { status: 401 } }),
    getClaims: claims || (async () => ({ data: { claims: { sub: state.user } }, error: null })),
  };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  const route = load("src/app/api/workspace/route.ts");
  return {
    tables, state, load,
    get: async (part) => { const r = await route.GET(new Request(origin + "/api/workspace" + (part ? "?deel=" + part : ""))); return { status: r.status, body: await r.json() }; },
    put: async (data, version) => { const r = await route.PUT(new Request(origin + "/api/workspace", { method: "PUT", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ data, version }) })); return { status: r.status, body: await r.json() }; },
  };
}

test("werkruimte laden en bewaren met merkjes: in de database staat steeds de echte foto", async (t) => {
  const s = server(t);
  const text = (await s.get("tekst")).body;
  assert.ok(JSON.stringify(text).length < 20_000);
  const mark = text.data.profile.media[0];
  assert.match(mark, IMAGE_MARK);
  assert.deepEqual((await s.get("beelden")).body.images, { [mark]: photo("A") });
  assert.equal((await s.get()).body.data.profile.media[0], photo("A"), "zonder deel: het hele document, zoals altijd");
  const saved = await s.put({ profile: { ...text.data.profile, name: "Nieuw", media: [mark, photo("C")] }, posts: [] }, 1);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(s.tables.business_profiles[0].data.profile.media, [photo("A"), photo("C")]);
  assert.equal(s.tables.business_profiles[0].data.profile.name, "Nieuw");
});

test("een merkje van een ander of een verzonnen merkje geeft niets prijs en bewaart niets", async (t) => {
  const s = server(t);
  const stranger = "beeld:" + print(photo("B"));
  for (const mark of [stranger, "beeld:" + "0".repeat(64)]) {
    const r = await s.put({ profile: { name: "A", media: [mark] }, posts: [] }, 1);
    assert.equal(r.status, 409);
    assert.ok(!JSON.stringify(r.body).includes("base64"));
  }
  assert.deepEqual(s.tables.business_profiles[0].data.profile.media, [photo("A")]);
  assert.equal(s.tables.business_profiles[0].version, 1);
});

// ---------- Toegang ----------
test("een token dat iemand anders noemt dan Supabase bevestigt, geeft nooit diens werkruimte", async (t) => {
  const s = server(t, { claims: async () => ({ data: { claims: { sub: "uB" } }, error: null }) });
  const { workspace } = s.load("src/lib/server/access.ts");
  assert.equal((await workspace()).workspaceId, "wA");
  s.state.user = null; // de sessie is beëindigd, het token is nog geldig
  await assert.rejects(workspace(), { status: 401 });
  assert.equal((await s.get("beelden")).status, 401);
});
test("zonder leesbare sleutels werkt de controle zoals vroeger", async (t) => {
  const s = server(t, { claims: async () => { throw new Error("sleutels niet bereikbaar"); } });
  const { workspace } = s.load("src/lib/server/access.ts");
  assert.equal((await workspace()).workspaceId, "wA");
  s.tables.workspaces[0].access_status = "suspended";
  await assert.rejects(workspace(), { status: 403 });
});
