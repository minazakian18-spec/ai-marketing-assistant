import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";
import { brandFileIds, brandPhotosOf, inlineBrandPhotos, putBackBrandPhotos, replaceBrandPhotos } from "../src/lib/brand-photos.ts";
import { strategyValid, defaultStrategy } from "../src/lib/brand-strategy.ts";
import { productValid } from "../src/lib/brand-model.ts";

// Brand Hub pictures go from the workspace document to the Bibliotheek:
// copied, read back and compared first, replaced after that, and back again.
// Old (text), new (reference) and mixed records all stay valid.

const origin = "https://mafix.test";
const sharp = (await import("sharp")).default;
const image = async (color, type = "webp") => `data:image/${type};base64,` + (await sharp({ create: { width: 300, height: 300, channels: 3, background: color } })[type]().toBuffer()).toString("base64");
const [logo, one, two, look, dish] = await Promise.all([image("#111111", "png"), image("#c0392b"), image("#27ae60", "jpeg"), image("#2980b9"), image("#f1c40f")]);
const REF = /^\/api\/library\/media\/[0-9a-f-]{36}$/;
const chosen = "/api/library/media/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const oldProfile = () => ({ name: "Da Giovanni", description: "Trattoria", logo, media: [one, two], strategy: { ...structuredClone(defaultStrategy), referenceImages: [look] }, productList: [{ id: "p1", name: "Pizza", photo: dish }, { id: "p2", name: "Pasta" }] });
const document = (profile) => ({
  profile,
  posts: [{ id: "a", status: "draft", caption: "Hoi", media: [one] }, { id: "b", status: "draft", caption: "Zonder foto" }],
  email: { settings: { days: [1] }, campaigns: [{ id: "m", hero: two }, { id: "n", hero: "" }] },
  contacts: [{ id: "c", email: "gast@voorbeeld.test" }],
});

function env({ user = "u1", profile = oldProfile(), used = 0, plan = null } = {}) {
  const tables = {
    workspace_members: [{ user_id: "u1", workspace_id: "w1", role: "OWNER", created_at: "1" }, { user_id: "u2", workspace_id: "w1", role: "MEMBER", created_at: "1" }, { user_id: "u3", workspace_id: "w2", role: "OWNER", created_at: "1" }],
    workspaces: [{ id: "w1", deleted_at: null, access_status: "approved" }, { id: "w2", deleted_at: null, access_status: "approved" }],
    business_profiles: [{ workspace_id: "w1", version: 4, data: document(profile) }, { workspace_id: "w2", version: 1, data: document(oldProfile()) }],
    profiles: [{ id: "u1", full_name: "Test" }],
    subscriptions: plan ? [{ workspace_id: "w1", plan, status: "active" }] : [],
    library_files: used ? [{ id: crypto.randomUUID(), workspace_id: "w1", name: "vol", size_bytes: used, storage_path: "w1/vol" }] : [],
    library_albums: ["w1", "w2"].map((w) => ({ id: crypto.randomUUID(), workspace_id: w, system_key: "brand", name: "Brand assets" })),
    audit_logs: [],
  };
  const state = { user, damage: false, failUpload: 0, beforeWrite: null };
  const db = memoryDb(tables, { uuid: true });
  db.auth = { getUser: async () => ({ data: { user: state.user ? { id: state.user, email: "eigenaar@voorbeeld.test" } : null }, error: null }) };
  const rpc = db.rpc;
  db.rpc = async (name, args) => (name === "library_usage" ? { data: tables.library_files.filter((f) => f.workspace_id === args.p_workspace).reduce((n, f) => n + f.size_bytes, 0), error: null } : rpc(name, args));
  const objects = new Map();
  let uploads = 0;
  db.storage = {
    from: () => ({
      upload: async (p, b) => (++uploads === state.failUpload ? { error: { message: "storage down" } } : (objects.set(p, Buffer.from(b)), { error: null })),
      download: async (p) => {
        await state.beforeWrite?.();
        return objects.has(p) ? { data: new Blob([state.damage ? objects.get(p).subarray(1) : objects.get(p)]), error: null } : { data: null, error: { message: "not found" } };
      },
      createSignedUrl: async (p) => ({ data: { signedUrl: "https://storage.test/" + p }, error: null }),
      remove: async (list) => (list.forEach((p) => objects.delete(p)), { error: null }),
    }),
  };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  const send = async (file, url, method, body, from = origin) => {
    const r = await load(file)[method](new Request(origin + url, { method, headers: { origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() };
  };
  return {
    tables, state, objects, load,
    doc: (w = "w1") => tables.business_profiles.find((b) => b.workspace_id === w),
    files: (w = "w1") => tables.library_files.filter((f) => f.workspace_id === w && f.name !== "vol"),
    act: (action, from) => send("src/app/api/library/brand-photos/route.ts", "/api/library/brand-photos", "POST", { action }, from),
    remove: (ids) => send("src/app/api/library/files/route.ts", "/api/library/files", "DELETE", { ids }),
  };
}
const quiet = (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "info", () => {});
};

test("old record: every brand photo is copied exactly, then replaced; the rest is untouched", async () => {
  const e = env();
  const before = structuredClone(e.doc().data);
  const other = structuredClone(e.doc("w2"));
  const r = await e.act("move");
  assert.deepEqual(r, { status: 200, body: { moved: 5, skipped: 0, full: false } });
  const { data, version } = e.doc();
  assert.equal(version, 5, "saved once, through the version lock");
  assert.equal(inlineBrandPhotos(data.profile).length, 0);
  assert.equal(brandPhotosOf(data.profile).every((p) => REF.test(p.src)), true);
  assert.equal(data.posts[0].media[0], data.profile.media[0], "the same photo in a post follows");
  assert.equal(data.email.campaigns[0].hero, data.profile.media[1]);
  // Put the text back by hand: then nothing else may differ.
  const back = new Map(brandPhotosOf(data.profile).map((p, i) => [p.src, brandPhotosOf(before.profile)[i].src]));
  assert.deepEqual(replaceBrandPhotos(data, back).data, before);
  // The files hold the exact bytes, in the own folder and the brand album.
  const album = e.tables.library_albums.find((a) => a.workspace_id === "w1" && a.system_key === "brand");
  assert.equal(e.files().length, 5);
  for (const f of e.files()) {
    assert.match(f.storage_path, /^w1\//);
    assert.equal(f.album_id, album.id);
  }
  const first = e.files().find((f) => data.profile.media[0].endsWith(f.id));
  assert.equal(e.objects.get(first.storage_path).toString("base64"), one.split(",")[1]);
  assert.equal(e.files().filter((f) => f.kind === "logo").length, 1);
  assert.deepEqual(e.doc("w2"), other, "another customer is not touched");
});

test("mixed and new records: references stay, a second run does nothing", async () => {
  const e = env({ profile: { ...oldProfile(), logo: chosen, media: [chosen, one] } });
  assert.equal((await e.act("move")).body.moved, 3);
  assert.equal(e.doc().data.profile.logo, chosen);
  assert.equal(e.doc().data.profile.media[0], chosen);
  assert.match(e.doc().data.profile.media[1], REF);
  const after = structuredClone(e.doc());
  assert.deepEqual((await e.act("move")).body, { moved: 0, skipped: 0, full: false });
  assert.deepEqual(e.doc(), after);
  const empty = env({ profile: { name: "Nieuw" } });
  assert.deepEqual((await empty.act("move")).body, { moved: 0, skipped: 0, full: false });
  assert.equal(empty.doc().version, 4);
});

test("the way back gives exactly the same record and keeps the files", async () => {
  const e = env();
  const before = structuredClone(e.doc().data.profile);
  await e.act("move");
  assert.deepEqual((await e.act("restore")).body, { restored: 5, left: 0 });
  assert.deepEqual(e.doc().data.profile, before);
  assert.equal(e.files().length, 5);
  // And forward again: the copies are reused.
  assert.equal((await e.act("move")).body.moved, 5);
  assert.equal(e.files().length, 5);
});

test("the way back leaves chosen, changed and missing files as a reference", async (t) => {
  quiet(t);
  const e = env({ profile: { ...oldProfile(), logo: chosen } });
  await e.act("move");
  const p = e.doc().data.profile;
  const file = e.files().find((f) => p.media[0].endsWith(f.id));
  e.objects.set(file.storage_path, Buffer.from("iets anders"));
  assert.deepEqual((await e.act("restore")).body, { restored: 3, left: 2 });
  assert.equal(e.doc().data.profile.logo, chosen);
  assert.equal(e.doc().data.profile.media[0], p.media[0]);
});

test("a damaged copy, a failed upload or a full storage changes nothing in the record", async (t) => {
  quiet(t);
  for (const set of [(s) => (s.damage = true), (s) => (s.failUpload = 3)]) {
    const e = env();
    const before = structuredClone(e.doc());
    set(e.state);
    assert.equal((await e.act("move")).status, 502);
    assert.deepEqual(e.doc(), before);
    // Next time it works and finds the copies it already made.
    e.state.damage = false;
    e.state.failUpload = 0;
    assert.equal((await e.act("move")).body.moved, 5);
    assert.equal(e.files().length, 5);
  }
  const { quotaFor } = env().load("src/lib/server/library.ts");
  const full = env({ used: (await quotaFor("w1")) - 100 });
  const before = structuredClone(full.doc());
  const r = await full.act("move");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { moved: 0, skipped: 0, full: true });
  assert.deepEqual(full.doc(), before, "the photos keep working from the record");
  assert.equal(full.files().length, 0, "all or nothing: the customer never goes over the limit");
});

test("a save during the move is kept, not overwritten", async () => {
  const e = env();
  let done = false;
  e.state.beforeWrite = () => {
    if (done) return;
    done = true;
    const row = e.doc();
    row.data = { ...row.data, profile: { ...row.data.profile, name: "Nieuwe naam", media: [two] } };
    row.version++;
  };
  assert.equal((await e.act("move")).status, 200);
  const p = e.doc().data.profile;
  assert.equal(p.name, "Nieuwe naam");
  assert.equal(p.media.length, 1, "the photo that was removed meanwhile does not come back");
  assert.match(p.media[0], REF);
});

test("access: signed in, own workspace, owner or admin, own site only", async (t) => {
  quiet(t);
  const e = env();
  const before = structuredClone(e.tables.business_profiles);
  assert.equal((await e.act("move", "https://kwaad.test")).status, 403);
  e.state.user = "u2";
  assert.equal((await e.act("move")).status, 403);
  assert.equal((await e.act("restore")).status, 403);
  e.state.user = null;
  assert.equal((await e.act("move")).status, 401);
  assert.deepEqual(e.tables.business_profiles, before);
  // A reference to another customer's file gives nothing back.
  e.state.user = "u1";
  await e.act("move");
  e.state.user = "u3";
  const foreign = e.doc().data.profile.media[0];
  e.doc("w2").data.profile = { name: "Ander", media: [foreign] };
  assert.deepEqual((await e.act("restore")).body, { restored: 0, left: 1 });
  assert.equal(e.doc("w2").data.profile.media[0], foreign);
});

test("a file that the Brand Hub uses cannot be deleted; afterwards it can", async (t) => {
  quiet(t);
  const e = env();
  await e.act("move");
  const id = e.files()[1].id;
  const r = await e.remove([id]);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Brand Hub/);
  assert.equal(e.files().length, 5);
  e.doc().data.profile = { name: "Leeg" };
  assert.deepEqual(await e.remove([id]), { status: 200, body: { removed: 1 } });
  assert.deepEqual([...brandFileIds({ locations: { gevel: chosen } })], [chosen.split("/").pop()]);
});

test("the privacy download holds the photos themselves, before and after the move", async () => {
  const e = env();
  const before = structuredClone(e.doc().data.profile);
  await e.act("move");
  const d = await (await e.load("src/app/api/privacy/route.ts").GET()).json();
  assert.deepEqual(d.workspace.profile, before);
  assert.match(e.doc().data.profile.logo, REF, "only the download changes");
});

test("validation accepts text and references, and still refuses anything else", () => {
  const { brandAssetsValid } = env().load("src/lib/server/brand-validation.ts");
  const strategy = (referenceImages) => ({ ...structuredClone(defaultStrategy), referenceImages });
  for (const list of [[look], [chosen], [look, chosen]]) {
    assert.equal(strategyValid(strategy(list)), true);
    assert.equal(brandAssetsValid({ logo: chosen, media: [one, chosen], strategy: strategy(list) }, {}), true);
  }
  for (const bad of ["https://elders.test/foto.jpg", "/api/library/media/../../x", "javascript:alert(1)", "data:image/svg+xml;base64,PHN2Zz4="]) {
    assert.equal(strategyValid(strategy([bad])), false, bad);
    assert.equal(brandAssetsValid({ strategy: strategy([bad]) }, {}), false, bad);
    assert.equal(brandAssetsValid({ media: [bad] }, {}), false, bad);
  }
  assert.equal(productValid({ id: "p", active: true, source: "manual", photo: "https://elders.test/x.jpg" }), false);
});

test("replacing only touches exact matches and never changes its input", () => {
  const doc = document(oldProfile());
  const copy = structuredClone(doc);
  const r = replaceBrandPhotos(doc, new Map([[one, chosen]]));
  assert.equal(r.replaced, 2);
  assert.deepEqual(doc, copy);
  assert.equal(putBackBrandPhotos({}, new Map()).replaced, 0);
  assert.deepEqual(brandPhotosOf(null), []);
  assert.deepEqual(replaceBrandPhotos({ posts: [null], profile: null }, new Map([[one, chosen]])).data, { posts: [null], profile: null });
});
