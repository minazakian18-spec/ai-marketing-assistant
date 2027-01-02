import test from "node:test";
import assert from "node:assert/strict";
import { serverLoader } from "./helpers/server-loader.mjs";

// Content Studio > Maken: the rules of the five steps and how the route is
// stored: normal posts, an e-mail and a text that belong to one campaign.

const load = serverLoader({});
const route = load("src/lib/content-route.ts");
const store = load("src/lib/content-route-store.ts");
const camp = load("src/lib/campaigns.ts");

const PHOTO = "/api/library/media/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const texts = { instagram: { caption: "Verse pizza", hashtags: "#pizza" }, instagram_story: { text: "Verse pizza" }, facebook: { caption: "Kom proeven" }, facebook_story: { text: "Kom proeven" }, email: { subject: "Nieuw", preview: "Proef het", body: "Hallo [voornaam]", cta: "Reserveer" }, copy: { title: "Tekst", body: "Website" } };
const empty = () => ({ profile: { name: "Telepizza" }, posts: [], campaigns: [] });
const ids = () => { let n = 0; return () => "id" + n++; };
const draft = (o = {}) => ({ id: "c1", route: route.emptyRoute({ step: 4, parts: [...route.ROUTE_PARTS], style: "sfeer", goal: "promo", details: { what: "Pizza met drankje" }, photo: PHOTO, ...o }), texts, moments: {} });

test("a style: own choice per part, the chosen one, or what fits the subject", () => {
  assert.equal(route.styleFor({ style: "sfeer", styles: { email: "persoonlijk" } }, "email"), "persoonlijk");
  assert.equal(route.styleFor({ style: "sfeer", goal: "promo" }, "instagram"), "sfeer");
  assert.equal(route.styleFor({ style: "verras", goal: "promo" }), "aanbieding");
  assert.equal(route.styleFor({ style: "verras", goal: "behind" }), "persoonlijk");
  assert.equal(route.styleFor({ style: "verras", goal: "event" }), "feestelijk");
  assert.equal(route.styleFor({ style: "verras", goal: "product" }), "strak");
  assert.equal(route.styleFor({}), "sfeer");
});

test("six styles; each can be saved on a route", () => {
  assert.deepEqual(route.ROUTE_STYLES.map((s) => s.id), [...route.ROUTE_STYLE_IDS]);
  assert.equal(route.ROUTE_STYLES.length, 6);
  for (const s of route.ROUTE_STYLES) assert.ok(route.routeValid(route.emptyRoute({ style: s.id, styles: { email: s.id } })), s.id);
});

test("the brief has only what the customer filled in", () => {
  const b = route.routeBrief({ goal: "promo", details: { what: "Pizza met drankje", cta: "Bestel", onbekend: "geheim" } });
  assert.match(b, /^Pizza met drankje\n/);
  assert.match(b, /Bestel/);
  assert.doesNotMatch(b, /geheim/);
});

test("the goal buttons are a help, not a must; an empty subject stops the route", () => {
  assert.deepEqual(route.missingSubject({ details: { what: "Truffelweken in december" } }), []);
  assert.equal(route.missingSubject({ details: {} }).length, 1);
  assert.match(route.missingSubject({ goal: "promo", details: {} })[0], /^Vul nog in/);
});

test("a part is only ready without open places, with a text and, for Instagram, a photo", () => {
  for (const p of route.ROUTE_PARTS) assert.deepEqual(route.partProblems(p, texts, PHOTO), [], p);
  assert.match(route.partProblems("instagram", texts, "")[0], /foto/);
  assert.deepEqual(route.partProblems("facebook", texts, ""), [], "Facebook accepts a text alone");
  assert.match(route.partProblems("facebook", { facebook: { caption: "Nu voor [prijs]" } }, "")[0], /prijs/);
  assert.match(route.partProblems("email", { email: { ...texts.email, subject: " " } }, "")[0], /onderwerp/);
  assert.deepEqual(route.openSpots("Hallo [voornaam], voor [prijs] en [prijs]"), ["[prijs]"]);
});

test("writing: every part becomes a normal draft of one campaign; saving twice makes no doubles", () => {
  const before = empty();
  const one = store.writeRoute(before, draft(), { newId: ids() });
  assert.deepEqual(before, empty(), "the input is not changed");
  assert.equal(one.ws.posts.length, 4);
  assert.equal(one.ws.email.campaigns.length, 1);
  assert.equal(one.ws.copies.length, 1);
  for (const i of [...one.ws.posts, ...one.ws.email.campaigns, ...one.ws.copies]) { assert.equal(i.campaignId, "c1"); assert.equal(i.status, "draft"); }
  assert.ok(camp.campaignLinksValid(one.ws));
  assert.ok(camp.campaignValid(one.ws.campaigns[0]));
  const two = store.writeRoute(one.ws, { ...draft(), route: one.route, texts: { ...texts, facebook: { caption: "Anders" }, instagram: { caption: "Niet bedoeld", hashtags: "" } } }, { parts: ["facebook"], newId: ids() });
  assert.equal(two.ws.posts.length, 4);
  assert.equal(store.partRecord(two.ws, two.route, "facebook").caption, "Anders");
  assert.equal(store.partRecord(two.ws, two.route, "instagram").caption, "Verse pizza", "only the changed part is written");
});

test("unticking removes the draft, never something planned; published items stay as they are", () => {
  const one = store.writeRoute(empty(), draft(), { newId: ids() });
  const ws = { ...one.ws, posts: one.ws.posts.map((p) => (p.id === one.route.items.instagram ? { ...p, status: "published" } : p.id === one.route.items.facebook ? { ...p, status: "scheduled" } : p)) };
  const two = store.writeRoute(ws, { ...draft(), route: { ...one.route, parts: ["instagram"] }, texts: { ...texts, instagram: { caption: "Te laat", hashtags: "" } } }, { parts: ["instagram"] });
  assert.deepEqual(two.ws.posts.map((p) => p.status).sort(), ["published", "scheduled"]);
  assert.equal(two.ws.posts.find((p) => p.status === "published").caption, "Verse pizza");
  assert.equal(two.ws.email.campaigns.length, 0);
});

test("a new version keeps the previous text in the history", () => {
  const one = store.writeRoute(empty(), draft(), { newId: ids() });
  const two = store.writeRoute(one.ws, { ...draft(), route: one.route, texts: { ...texts, instagram: { caption: "Versie twee", hashtags: "" } } }, { parts: ["instagram"], version: ["instagram"] });
  const p = store.partRecord(two.ws, two.route, "instagram");
  assert.equal(p.caption, "Versie twee");
  assert.equal(p.history[0].caption, "Verse pizza");
});

test("planning keeps the clean photo on the route and the story with its text on the post", () => {
  const ready = PHOTO.replace(/a{12}$/, "bbbbbbbbbbbb");
  const at = "2027-02-01T17:00";
  const one = store.writeRoute(empty(), { ...draft(), moments: { instagram_story: at } }, { status: { instagram_story: "scheduled" }, media: { instagram_story: ready }, newId: ids() });
  const p = store.partRecord(one.ws, one.route, "instagram_story");
  assert.deepEqual([p.status, p.date, p.media], ["scheduled", at, [ready]]);
  assert.equal(one.route.photo, PHOTO);
  assert.equal(store.partRecord(one.ws, one.route, "instagram").status, "draft", "the others are not planned along");
});

test("reading back gives the same texts, also after a change elsewhere; a removed part is forgotten", () => {
  const one = store.writeRoute(empty(), draft(), { newId: ids() });
  const ws = { ...one.ws, posts: one.ws.posts.filter((p) => p.id !== one.route.items.facebook).map((p) => (p.id === one.route.items.instagram ? { ...p, caption: "Via Social" } : p)) };
  const r = store.readRoute(ws, "c1");
  assert.equal(r.texts.instagram.caption, "Via Social");
  assert.equal(r.texts.email.subject, "Nieuw");
  assert.equal(r.route.items.facebook, undefined);
  assert.equal(store.readRoute(ws, "nope"), null);
});

test("Verder waar je was: unfinished routes; removing one keeps what is planned", () => {
  const one = store.writeRoute(empty(), draft(), { newId: ids() });
  assert.equal(store.openRoutes(one.ws).length, 1);
  assert.equal(store.lastStyle(one.ws), "sfeer");
  const done = store.writeRoute(one.ws, { ...draft(), route: { ...one.route, done: true } });
  assert.equal(store.openRoutes(done.ws).length, 0);
  const planned = { ...one.ws, posts: one.ws.posts.map((p) => (p.id === one.route.items.facebook ? { ...p, status: "scheduled" } : p)) };
  const gone = store.removeRoute(planned, "c1");
  assert.deepEqual(gone.posts.map((p) => [p.status, p.campaignId]), [["scheduled", undefined]]);
  assert.equal(gone.campaigns.length, 0);
  assert.ok(camp.campaignLinksValid(gone));
});

test("the save check refuses anything that does not belong in a route", () => {
  const ok = route.emptyRoute({ parts: ["email"], style: "verras", photo: PHOTO });
  assert.ok(route.routeValid(ok));
  for (const bad of [null, { ...ok, version: 2 }, { ...ok, step: 9 }, { ...ok, parts: ["tiktok"] }, { ...ok, style: "x" }, { ...ok, photo: "https://elders.test/a.png" }, { ...ok, photo: "javascript:alert(1)" }, { ...ok, details: { what: "x".repeat(1201) } }, { ...ok, details: { what: { a: 1 } } }, { ...ok, items: { elders: "1" } }, { ...ok, goal: "x" }, { ...ok, done: "ja" }]) assert.equal(route.routeValid(bad), false, JSON.stringify(bad)?.slice(0, 80));
  const c = { id: "c", title: "t", goal: "goed", source: "studio", createdAt: "1", updatedAt: "1" };
  assert.equal(camp.campaignValid({ ...c, route: ok }), true);
  assert.equal(camp.campaignValid({ ...c, route: { ...ok, step: 9 } }), false);
});
