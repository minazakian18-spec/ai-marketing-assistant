import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findDuplicates, findIncomplete, mergeGroup, ruleSegment, addTag, contactsCsv, sortContacts, analysisFeatures, optInLabel } from "../src/lib/contact-analysis.ts";
import { parseCsv, mapRows, mergeSynced, sheetRef } from "../src/lib/contact-import.ts";
import { contactValid } from "../src/lib/contact-data.ts";

// Contacten (December 2026): analysis, duplicates, export, linked-source sync
// and the AVG rules around them.

const NOW = Date.parse("2026-12-09T12:00:00Z");
const ago = (d) => new Date(NOW - d * 86400000).toISOString();
const contact = (over = {}) => ({
  id: "c-" + Math.random().toString(16).slice(2),
  firstName: "Sanne",
  lastName: "de Vries",
  email: "sanne@example.test",
  status: "Niet bevestigd",
  source: "import",
  createdAt: ago(200),
  ...over,
});

test("ruleSegment: new, inactive, regular and plain customers from stored dates only", () => {
  assert.equal(ruleSegment(contact({ createdAt: ago(5) }), NOW), "Nieuw");
  assert.equal(ruleSegment(contact({ createdAt: ago(200), lastActivityAt: ago(120) }), NOW), "Inactief");
  assert.equal(ruleSegment(contact({ createdAt: ago(200), lastActivityAt: ago(10) }), NOW), "Vaste klanten");
  assert.equal(ruleSegment(contact({ createdAt: ago(60), lastActivityAt: ago(10) }), NOW), "Klant");
});

test("findDuplicates: same e-mail, same phone (+31 / 06) or same full name; first names alone are not duplicates", () => {
  const a = contact({ id: "a", email: "A@x.test" });
  const b = contact({ id: "b", email: "a@x.test", firstName: "", lastName: "" });
  const c = contact({ id: "c", email: "c@x.test", firstName: "Jan", lastName: "", phone: "+31 6 1234 5678" });
  const d = contact({ id: "d", email: "d@x.test", firstName: "Piet", lastName: "", phone: "0612345678" });
  const e = contact({ id: "e", email: "e@x.test", firstName: "Jan", lastName: "" });
  const groups = findDuplicates([a, b, c, d, e]);
  assert.deepEqual(groups.map((g) => [g.reason, g.ids.sort().join()]), [["email", "a,b"], ["phone", "c,d"]]);
});

test("mergeGroup keeps the subscriber, fills gaps, never re-subscribes and refuses two consent records", () => {
  const sub = contact({ id: "s", createdAt: ago(10), phone: "", newsletter: { subscriberId: "x", status: "subscribed", source: "form" }, status: "Ingeschreven" });
  const old = contact({ id: "o", createdAt: ago(300), phone: "0612345678", tags: ["Lunch"], status: "Uitgeschreven" });
  const m = mergeGroup([old, sub]);
  assert.equal(m.keep.id, "s");
  assert.equal(m.keep.phone, "0612345678");
  assert.deepEqual(m.keep.tags, ["Lunch"]);
  assert.equal(m.keep.status, "Uitgeschreven", "an unsubscribe always wins");
  assert.deepEqual(m.remove, ["o"]);
  assert.equal(mergeGroup([sub, { ...sub, id: "s2" }]), null);
});

test("findIncomplete and opt-in labels follow provable consent only", () => {
  const proven = contact({ phone: "0612345678", newsletter: { subscriberId: "x", status: "subscribed", source: "form" }, status: "Ingeschreven" });
  const stated = contact({ status: "Ingeschreven" });
  assert.equal(optInLabel(proven), "Ja");
  assert.equal(optInLabel(stated), "Nee");
  assert.equal(findIncomplete([proven]).length, 0);
  assert.deepEqual(findIncomplete([stated])[0].missing, ["telefoon", "toestemming"]);
});

test("tags: trimmed, case-insensitive unique, at most 20, and valid in storage", () => {
  let c = contact();
  c = addTag(c, "  Vaste   gast ");
  c = addTag(c, "vaste gast");
  assert.deepEqual(c.tags, ["Vaste gast"]);
  for (let i = 0; i < 30; i++) c = addTag(c, "t" + i);
  assert.equal(c.tags.length, 20);
  assert.ok(contactValid({ ...c, source: "sync", sourceId: "abc", lastActivityAt: ago(1) }));
  assert.ok(!contactValid({ ...c, tags: ["x".repeat(41)] }));
});

test("CSV export: semicolons, BOM, quoting and no spreadsheet formulas", () => {
  const csv = contactsCsv([contact({ firstName: "=HYPERLINK(1)", company: 'Café "De Hoek"; Utrecht' })], () => "Website");
  assert.ok(csv.startsWith("\uFEFFVoornaam;"));
  assert.match(csv, /\n'=HYPERLINK\(1\);/);
  assert.match(csv, /"Café ""De Hoek""; Utrecht"/);
});

test("sortContacts: by name, empty values last in both directions", () => {
  const list = [contact({ id: "1", firstName: "Bram", lastName: "" }), contact({ id: "2", phone: "" }), contact({ id: "3", firstName: "Anna", lastName: "", phone: "06" })];
  assert.deepEqual(sortContacts(list, "name", "asc", () => "").map((c) => c.id), ["3", "1", "2"]);
  assert.deepEqual(sortContacts(list, "phone", "desc", () => "").map((c) => c.id)[2], "2");
});

test("AI features contain no names, e-mail addresses or phone numbers", () => {
  const f = analysisFeatures([contact({ phone: "0612345678", company: "Bakkerij" })], () => "Website", NOW);
  const text = JSON.stringify(f);
  for (const secret of ["Sanne", "de Vries", "sanne@example.test", "0612345678", "Bakkerij"]) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(Object.keys(f[0]).sort(), ["days_since_activity", "days_since_added", "has_company", "i", "marketing_opt_in", "segment", "source", "tags"]);
});

test("parseCsv handles quotes, commas, CRLF and BOM; mapRows applies the mapping", () => {
  const sheet = parseCsv('\uFEFFNaam,E-mail\r\n"de Vries, S","s@x.test"\r\n"He said ""hi""",h@x.test\n,\n');
  assert.deepEqual(sheet.headers, ["Naam", "E-mail"]);
  assert.deepEqual(sheet.rows, [["de Vries, S", "s@x.test"], ['He said "hi"', "h@x.test"]]);
  assert.deepEqual(mapRows(sheet, { Naam: "firstName", "E-mail": "email" })[0], { firstName: "de Vries, S", email: "s@x.test" });
});

test("mergeSynced: adds as 'Niet bevestigd', fills gaps only, skips invalid, repeats and rows over the plan limit", () => {
  const existing = [contact({ id: "e", email: "known@x.test", phone: "", status: "Ingeschreven" })];
  let n = 0;
  const { contacts, result } = mergeSynced(
    existing,
    [{ email: "known@x.test", phone: "0611111111", firstName: "Other" }, { email: "new@x.test", firstName: "Nina" }, { email: "NEW@x.test" }, { email: "nope" }, { email: "over@x.test" }],
    { sourceId: "s1", origin: "Klantenlijst", now: ago(0), limit: 2, newId: () => "n" + n++ },
  );
  assert.deepEqual(result, { added: 1, updated: 1, skipped: 3 });
  const known = contacts.find((c) => c.id === "e");
  assert.equal(known.phone, "0611111111");
  assert.equal(known.firstName, "Sanne", "filled values are never overwritten");
  assert.equal(known.status, "Ingeschreven", "status never changes by a sync");
  const added = contacts.find((c) => c.email === "new@x.test");
  assert.equal(added.status, "Niet bevestigd");
  assert.equal(added.source, "sync");
  assert.equal(added.sourceId, "s1");
  assert.ok(contactValid(added));
});

test("sheetRef accepts only docs.google.com sheet links (no other hosts: no scraping)", () => {
  assert.deepEqual(sheetRef("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/edit#gid=42"), { sheetId: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123", gid: "42" });
  assert.equal(sheetRef("https://evil.test/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123"), null);
  assert.equal(sheetRef("http://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123"), null);
  assert.equal(sheetRef("https://docs.google.com.evil.test/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123"), null);
});

test("server wiring: cron needs the secret, sources need a confirmation, the sheet URL is built by Mavix", () => {
  const cron = readFileSync("src/app/api/cron/contacts/route.ts", "utf8");
  assert.match(cron, /cronAuthorized\(request\)/);
  const sources = readFileSync("src/app/api/contacts/sources/route.ts", "utf8");
  assert.match(sources, /permission: z\.literal\(true\)/);
  const sync = readFileSync("src/lib/server/contact-sync.ts", "utf8");
  assert.match(sync, /https:\/\/docs\.google\.com\/spreadsheets\/d\/\$\{encodeURIComponent\(sheetId\)\}\/export\?format=csv/);
  const analyze = readFileSync("src/app/api/contacts/analyze/route.ts", "utf8");
  assert.match(analyze, /metered\(auth, "contact_analysis"/);
  assert.ok(!/email|phone|firstName/.test(analyze.split("const feature")[1].split("export")[0]), "analysis input schema has no personal fields");
  const migration = readFileSync("supabase/migrations/20261209120000_contact_sources.sql", "utf8");
  assert.match(migration, /enable row level security/);
});
