import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { serverLoader, memoryDb } from "./helpers/server-loader.mjs";

// "E-mail maken" as a five-step wizard: types, audiences from Contacten (only
// opt-in counts), topic ideas, Brand Hub defaults, three subject lines, a
// suggested send time, the mandatory unsubscribe link and the per-mail
// opens/clicks for the overview. No provider is ever called for real.

const wizard = await import("../src/lib/email-wizard.ts");
const model = await import("../src/lib/email-model.ts");
const send = await import("../src/lib/email-send.ts");

const contact = (o) => ({ id: o.id || o.email, firstName: "", lastName: "", email: o.email, status: "Ingeschreven", source: "manual", createdAt: "2026-01-01T00:00:00.000Z", ...o });
const subscribed = (email, o = {}) => contact({ email, source: "newsletter", newsletter: { subscriberId: "s-" + email, status: "subscribed", source: "form" }, ...o });

test("step 1: exactly six e-mail types with an explanation, mapped to existing campaign kinds", () => {
  assert.deepEqual(
    wizard.EMAIL_TYPES.map((t) => t.label),
    ["Aanbieding of actie", "Nieuwsbrief", "Nieuw product of nieuwe dienst", "Evenement of uitnodiging", "Klanten terughalen", "Bedankje of feestdag"],
  );
  for (const t of wizard.EMAIL_TYPES) {
    assert.ok(t.hint.length > 10, "every card explains itself");
    assert.ok(model.emailKinds.includes(t.kind));
  }
  assert.equal(wizard.WIZARD_STEPS.length, 5);
  assert.equal(wizard.typeForKind("Create Promotion"), "offer");
  assert.equal(wizard.typeForKind("Re-engagement Email"), "winback");
});

test("step 2: segments and tags from Contacten; only contacts with a recorded opt-in count", () => {
  const contacts = [
    subscribed("vaste@x.test", { group: "Vaste klanten", tags: ["Lunch"] }),
    subscribed("nieuw@x.test", { group: "Nieuw" }),
    subscribed("eigen@x.test", { group: "Bedrijven" }),
    contact({ email: "import@x.test", group: "Vaste klanten", source: "import" }), // "Ingeschreven" by hand: no proof
    contact({ email: "weg@x.test", group: "Vaste klanten", status: "Uitgeschreven", tags: ["Lunch"] }),
    subscribed("dubbel@x.test", { group: "Inactief" }),
    subscribed("DUBBEL@x.test", { id: "other", group: "Inactief" }),
  ];
  const options = wizard.audienceOptions(contacts);
  const by = Object.fromEntries(options.map((o) => [o.id, o]));
  assert.deepEqual(
    options.slice(0, 4).map((o) => o.label),
    ["Alle contacten", "Vaste klanten", "Nieuwe klanten", "Inactief"],
  );
  assert.equal(by["Alle contacten"].optIn, 4, "duplicates counted once, no proof = no opt-in");
  assert.equal(by["VIP klanten"].optIn, 1);
  assert.equal(by["Inactief 60+ dagen"].optIn, 1);
  assert.equal(by["Bedrijven"].kind, "group");
  assert.equal(by["tag:Lunch"].kind, "tag");
  assert.equal(by["tag:Lunch"].optIn, 1, "the unsubscribed contact with the same tag is not counted");
  assert.deepEqual(wizard.audienceCounts("VIP klanten", contacts), { optIn: 1, withoutOptIn: 1 });
  assert.deepEqual(wizard.audienceCounts("VIP klanten + tag:Lunch + Bedrijven", contacts), { optIn: 2, withoutOptIn: 1 });
  assert.equal(wizard.audienceLabel("VIP klanten + tag:Lunch"), "Vaste klanten + Tag “Lunch”");
});

test("step 2: choosing groups; 'Alle contacten' stands on its own", () => {
  assert.equal(wizard.toggleAudience("Alle contacten", "VIP klanten"), "VIP klanten");
  assert.equal(wizard.toggleAudience("VIP klanten", "tag:Lunch"), "VIP klanten + tag:Lunch");
  assert.equal(wizard.toggleAudience("VIP klanten + tag:Lunch", "VIP klanten"), "tag:Lunch");
  assert.equal(wizard.toggleAudience("tag:Lunch", "tag:Lunch"), "Alle contacten");
  assert.equal(wizard.toggleAudience("VIP klanten", "Alle contacten"), "Alle contacten");
  assert.equal(wizard.toggleAudience("Nieuwsbriefabonnees", "Nieuwe klanten"), "Nieuwe klanten", "the older 'everyone' name is replaced, not combined");
});

test("the server sends to the same people: tags and own segments narrow the list instead of mailing everyone", () => {
  const consented = [
    { subscriberId: "s1", email: "a@x.test", name: "" },
    { subscriberId: "s2", email: "b@x.test", name: "" },
    { subscriberId: "s3", email: "c@x.test", name: "" },
  ];
  const contacts = [
    { email: "a@x.test", group: "Bedrijven", status: "Ingeschreven" },
    { email: "b@x.test", group: "Nieuw", tags: ["Lunch"], status: "Ingeschreven" },
    { email: "c@x.test", group: "Vaste klanten", status: "Ingeschreven" },
  ];
  assert.deepEqual(send.campaignRecipients("Bedrijven", consented, contacts).recipients.map((r) => r.subscriberId), ["s1"]);
  assert.deepEqual(send.campaignRecipients("tag:Lunch", consented, contacts).recipients.map((r) => r.subscriberId), ["s2"]);
  assert.deepEqual(send.campaignRecipients("VIP klanten + tag:Lunch", consented, contacts).recipients.map((r) => r.subscriberId), ["s2", "s3"]);
  assert.equal(send.campaignRecipients("Alle contacten", consented, contacts).recipients.length, 3);
  assert.equal(send.audienceValid("VIP klanten + tag:Lunch"), true);
  assert.equal(send.audienceValid("tag:"), false);
  assert.equal(send.audienceValid(""), false);
  assert.equal(send.audienceValid("a\u0000b"), false);
});

test("step 3: 3 to 5 ideas per type from Brand Hub, season and holidays, without invented discounts", () => {
  const profile = { name: "Bakkerij Zon", productList: [{ id: "1", name: "Kerststol", active: true }], offers: "Gratis koffie bij elk gebak" };
  const december = new Date(2026, 11, 9, 10);
  for (const t of wizard.EMAIL_TYPES) {
    const ideas = wizard.emailTopicIdeas(t.id, profile, december);
    assert.ok(ideas.length >= 3 && ideas.length <= 5, t.id + " gives 3–5 ideas");
    assert.ok(ideas.every((i) => i.title && i.note));
    assert.ok(!ideas.some((i) => /\d+\s?%|€\s?\d/.test(i.title + i.note)), "no made-up percentages or prices");
  }
  const thanks = wizard.emailTopicIdeas("thanks", profile, december).map((i) => i.title);
  assert.ok(thanks.some((t) => t.includes("Fijne kerstdagen")), "upcoming Christmas becomes a greeting");
  assert.ok(thanks.some((t) => t.includes("Bedankt voor een mooi jaar")));
  assert.ok(wizard.emailTopicIdeas("offer", profile, december).some((i) => i.title.includes("Gratis koffie bij elk gebak")), "the Brand Hub offer is used as given");
  assert.ok(wizard.emailTopicIdeas("product", profile, december).some((i) => i.title.includes("Kerststol")));
});

test("step 4: details start filled in from the Brand Hub", () => {
  const d = wizard.wizardDefaults("offer", { name: "Zon", website: "bakkerijzon.nl", offers: "2 halen 1 betalen\nGratis koffie", media: ["data:image/png;base64,AAA"], strategy: { ctas: ["Bestel nu"] } });
  assert.equal(d.offer, "2 halen 1 betalen");
  assert.equal(d.cta, "Bestel nu");
  assert.equal(d.ctaUrl, "https://bakkerijzon.nl");
  assert.equal(d.hero, "data:image/png;base64,AAA");
  assert.equal(d.image, "brand");
  const plain = wizard.wizardDefaults("event", { name: "Zon", website: "", offers: "Iets" });
  assert.equal(plain.offer, "", "only an offer e-mail gets the offer prefilled");
  assert.equal(plain.cta, "Meld je aan", "type default when the Brand Hub has no CTA");
  assert.equal(plain.image, "none");
});

test("step 5: three different subject lines, a stable generation key and a suggested send time", async () => {
  assert.deepEqual(wizard.subjectChoices("Hallo", ["hallo", "Nieuw", " ", "Derde", "Vierde"]), ["Hallo", "Nieuw", "Derde"]);
  const a = wizard.generationKey({ type: "offer", audience: "Alle contacten", topic: "Kerst ", product: "", offer: "", code: "", cta: "Bekijk" });
  assert.equal(a, wizard.generationKey({ type: "offer", audience: "Alle contacten", topic: "Kerst", product: "", offer: "", code: "", cta: "Bekijk" }));
  assert.notEqual(a, wizard.generationKey({ type: "offer", audience: "VIP klanten", topic: "Kerst", product: "", offer: "", code: "", cta: "Bekijk" }));

  const monday = new Date(2026, 11, 7, 9, 0);
  assert.equal(wizard.suggestedSendTime(monday).value, "2026-12-08T10:00", "Monday morning → Tuesday 10:00");
  const tuesdayMorning = new Date(2026, 11, 8, 9, 0);
  assert.equal(wizard.suggestedSendTime(tuesdayMorning).value, "2026-12-10T10:00", "too soon to check → Thursday");
  const own = wizard.suggestedSendTime(monday, { bestTime: false, days: [5], time: "18:30" });
  assert.equal(own.value, "2026-12-11T18:30");
  assert.match(own.reason, /verzendinstellingen/);

  const { generateEmail } = await import("../src/lib/providers/email-mock.ts");
  const c = await generateEmail({ prompt: "Kerstactie", kind: "Create Promotion", profile: { name: "Zon", website: "", media: [] }, audience: "tag:Lunch", product: "", offer: "", useWebsite: false, variant: 0, goal: wizard.EMAIL_TYPES[0].goal, code: "KERST10" });
  assert.equal(c.subjects.length, 3);
  assert.equal(new Set(c.subjects).size, 3);
  assert.match(c.body, /KERST10/, "the owner's own code is used exactly");
  assert.equal(model.emailCampaignValid(c), true, "a tag audience is a valid stored audience");
});

test("campaigns with wizard progress, library images and subject options stay valid; broken ones are refused", () => {
  const base = { id: "e1", title: "Kerst", kind: "Create Promotion", prompt: "Kerst", subject: "", preview: "", sender: "Zon", audience: "VIP klanten + tag:Lunch", body: "", cta: "", ctaUrl: "", hero: "/api/library/media/11111111-1111-4111-8111-111111111111", footer: "Zon", status: "draft", date: "", createdAt: "1", source: "manual", variant: 0, reason: "" };
  const w = { ...wizard.emptyWizardState(), step: 3, type: "offer", code: "KERST10" };
  assert.equal(model.emailCampaignValid({ ...base, wizard: w, subjects: ["A", "B", "C"] }), true);
  assert.equal(model.emailCampaignValid({ ...base, wizard: { ...w, step: 6 } }), true, "6 = check and send");
  assert.equal(model.emailCampaignValid({ ...base, wizard: { ...w, step: 7 } }), false);
  assert.equal(model.emailCampaignValid({ ...base, wizard: { ...w, type: "spam" } }), false);
  assert.equal(model.emailCampaignValid({ ...base, subjects: ["1", "2", "3", "4"] }), false);
  assert.equal(model.emailCampaignValid({ ...base, hero: "https://elders.test/x.png" }), false);
  assert.equal(model.emailCampaignValid({ ...base, audience: "" }), false);
});

test("every campaign e-mail has an unsubscribe link; without one nothing is rendered", () => {
  const c = { subject: "Hoi", preview: "", body: "Tekst", cta: "", ctaUrl: "", hero: "" };
  assert.throws(() => send.renderCampaignEmail(c, { business: "Zon", address: "", unsubscribeUrl: "" }), /afmeldlink/);
  const m = send.renderCampaignEmail(c, { business: "Zon", address: "", unsubscribeUrl: "https://mavix.test/nieuwsbrief/afmelden?token=abc" });
  assert.match(m.html, /href="https:\/\/mavix\.test\/nieuwsbrief\/afmelden\?token=abc"[^>]*>Afmelden</);
  assert.match(m.text, /Afmelden: https:\/\/mavix\.test/);
});

test("the wizard UI: five steps, progress bar, back/next, no 'Meer opties', unsubscribe note, test mail and planning", () => {
  const ui = readFileSync("src/components/email/wizard.tsx", "utf8");
  assert.ok(!ui.includes("Meer opties"));
  assert.match(ui, /role="progressbar"[^>]*aria-valuemax=\{5\}/);
  assert.match(ui, /Stap \{step\} van 5/);
  assert.match(ui, /Vorige/);
  assert.match(ui, /Genereer e-mail/);
  assert.match(ui, /Volgende/);
  assert.match(ui, /Geef me ideeën/);
  assert.match(ui, /Stuur testmail naar mezelf/);
  assert.match(ui, /Nu versturen/);
  assert.match(ui, /Inplannen/);
  assert.match(ui, /afmeldlink/);
  assert.ok(!readFileSync("src/components/email/workspace.tsx", "utf8").includes("EmailCreate"), "the old form is gone");
});

// ------------------------------------------------------------------ server

const origin = "https://mavix.webbo-solutions.nl";
process.env.OAUTH_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");

function serverEnv(tables) {
  const db = memoryDb(tables, { uuid: true });
  const signed = [];
  db.storage = { from: () => ({ createSignedUrl: async (p, seconds) => (signed.push(seconds), { data: { signedUrl: "https://storage.test/" + p + "?sig=1" }, error: null }) }) };
  const load = serverLoader({
    [path.resolve("src/lib/server/supabase.ts")]: { adminClient: () => db, authClient: async () => db, appUrl: () => origin },
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  });
  return { db, tables, load, signed };
}

test("overview: opens and clicks per sent e-mail, counted from delivery events only", async () => {
  const { load } = serverEnv({
    email_campaign_runs: [
      { id: "r1", workspace_id: "w1", campaign_id: "e1", kind: "send", status: "sent", recipients: 3, sent: 3, created_at: "2026-12-01T10:00:00Z" },
      { id: "r2", workspace_id: "w1", campaign_id: "e1", kind: "test", status: "sent", recipients: 1, sent: 1, created_at: "2026-12-01T09:00:00Z" },
      { id: "r3", workspace_id: "w2", campaign_id: "x", kind: "send", status: "sent", recipients: 9, sent: 9, created_at: "2026-12-02T10:00:00Z" },
    ],
    email_deliveries: [
      { id: "d1", run_id: "r1", workspace_id: "w1", status: "delivered", opened_at: "t", clicked_at: "t" },
      { id: "d2", run_id: "r1", workspace_id: "w1", status: "delivered", opened_at: "t", clicked_at: null },
      { id: "d3", run_id: "r1", workspace_id: "w1", status: "bounced", opened_at: null, clicked_at: null },
      { id: "d4", run_id: "r3", workspace_id: "w2", status: "delivered", opened_at: "t", clicked_at: "t" },
    ],
  });
  const lib = load("src/lib/server/email-campaigns.ts");
  const items = await lib.sentCampaignStats("w1");
  assert.deepEqual(items, [{ campaignId: "e1", sentAt: "2026-12-01T10:00:00Z", status: "sent", recipients: 3, sent: 3, opened: 2, clicked: 1 }], "test e-mails and other workspaces are left out");
});

test("a Bibliotheek image in the e-mail becomes a long-lived signed https link; other images are dropped", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const { load, signed } = serverEnv({ library_files: [{ id, workspace_id: "w1", storage_path: "w1/a.jpg", mime_type: "image/jpeg" }] });
  const lib = load("src/lib/server/email-campaigns.ts");
  assert.equal(await lib.emailImageUrl("w1", "/api/library/media/" + id), "https://storage.test/w1/a.jpg?sig=1");
  assert.ok(signed[0] >= 30 * 24 * 3600, "valid long enough for e-mails opened later");
  assert.equal(await lib.emailImageUrl("w2", "/api/library/media/" + id), "", "another workspace's file is never linked");
  assert.equal(await lib.emailImageUrl("w1", "data:image/png;base64,AAA"), "");
});

test("five steps Doel, Doelgroep, Inhoud, Schrijfstijl, Afronding; older drafts open at the right step", () => {
  assert.deepEqual([...wizard.WIZARD_STEPS], ["Doel", "Doelgroep", "Inhoud", "Schrijfstijl", "Afronding"]);
  assert.equal(wizard.RESULT_STEP, 6);
  // Earlier layout: 4 = details (now part of Inhoud), 5 = check and send (now the result screen).
  assert.equal(wizard.migrateWizard({ ...wizard.emptyWizardState(), flow: undefined, step: 4 }).step, 3);
  assert.equal(wizard.migrateWizard({ ...wizard.emptyWizardState(), flow: undefined, step: 5 }).step, 6);
  assert.equal(wizard.migrateWizard({ ...wizard.emptyWizardState(), step: 5 }).step, 5, "current layout unchanged");
  // Conditional fields per goal.
  assert.deepEqual(wizard.contentFields("event"), { product: false, offer: false, code: false, event: true });
  assert.equal(wizard.contentFields("offer").offer, true);
  assert.equal(wizard.contentFields("thanks").offer, false);
});

test("Schrijfstijl starts from the brand voice; style and Afronding are validated and part of the generation key", () => {
  assert.deepEqual(wizard.styleDefaults({ voice: "" }), { tone: "vriendelijk", length: "gemiddeld", language: "nl", address: "je", emoji: "geen" });
  const formal = wizard.styleDefaults({ voice: "Zakelijk en formeel, we spreken klanten aan met u" });
  assert.equal(formal.tone, "zakelijk");
  assert.equal(formal.address, "u");
  const w = { ...wizard.emptyWizardState(), type: "offer", style: formal, finish: { contact: "Bel 020-1234567", deadline: "2026-12-24", sender: "Zon", extra: "" } };
  assert.equal(wizard.emailWizardValid(w), true);
  assert.equal(wizard.emailWizardValid({ ...w, style: { ...formal, tone: "boos" } }), false);
  assert.equal(wizard.emailWizardValid({ ...w, finish: { ...w.finish, extra: "x".repeat(601) } }), false);
  const k = { type: "offer", audience: "Alle contacten", topic: "Kerst", product: "", offer: "", code: "", cta: "Bekijk" };
  assert.equal(wizard.generationKey(k), JSON.stringify(["offer", "Alle contacten", "Kerst", "", "", "", "Bekijk"]), "older keys stay the same");
  assert.notEqual(wizard.generationKey({ ...k, style: formal }), wizard.generationKey({ ...k, style: { ...formal, address: "je" } }));
});

test("generated text: prices, percentages and codes the owner did not give are flagged", () => {
  assert.deepEqual(wizard.inventedClaims("Nu 20% korting met code WINTER10, vanaf €12,50.", ["Kerstmenu"]), ["20%", "€12,50", "WINTER10"]);
  assert.deepEqual(wizard.inventedClaims("Nu 20% korting met code WINTER10.", ["20% korting op alles", "WINTER10"]), []);
  assert.deepEqual(wizard.inventedClaims("Tot snel, het team van Zon.", []), []);
});

test("one structured AI answer: subject, preheader, greeting, body, CTA and closing; unusable output is refused", () => {
  const { load } = serverEnv({});
  const { parseEmailOutput } = load("src/lib/server/ai.ts");
  const out = parseEmailOutput(["SUBJECT: Ons kerstmenu", "SUBJECT_2: Proef de feestdagen", "SUBJECT_3: Kerst bij Zon", "PREVIEW: Reserveer op tijd", "CTA: Reserveer nu", "GREETING: Beste klant,", "CLOSING:", "Hartelijke groet,", "Team Zon", "BODY:", "Dit jaar serveren we een vijfgangen kerstmenu.", "", "Reserveer voor 20 december."].join("\n"));
  assert.equal(out.subject, "Ons kerstmenu");
  assert.equal(out.subjects.length, 3);
  assert.equal(out.preview, "Reserveer op tijd");
  assert.equal(out.cta, "Reserveer nu");
  assert.equal(out.greeting, "Beste klant,");
  assert.equal(out.closing, "Hartelijke groet,\nTeam Zon");
  assert.match(out.body, /^Beste klant,\n\nDit jaar serveren.*\n\nHartelijke groet,\nTeam Zon$/s);
  assert.throws(() => parseEmailOutput("SUBJECT: Alleen een onderwerp"), /geen bruikbare e-mail/);
  assert.throws(() => parseEmailOutput("BODY:\nTekst zonder onderwerp"), /onderwerpregel/);
});
