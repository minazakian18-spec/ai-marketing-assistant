import test from "node:test";
import assert from "node:assert/strict";
import { serverLoader } from "./helpers/server-loader.mjs";

const pure = serverLoader({});

const w = () => pure("src/lib/post-wizard.ts");

test("post flow: five goals, each with its own detail fields", () => {
  const { POST_GOALS } = w();
  assert.deepEqual(POST_GOALS.map((g) => g.id), ["product", "promo", "event", "mood", "behind"]);
  const promo = POST_GOALS.find((g) => g.id === "promo");
  assert.deepEqual(promo.fields.map((f) => f.id), ["what", "price", "until"]);
  const event = POST_GOALS.find((g) => g.id === "event");
  assert.ok(event.fields.some((f) => f.id === "date" && f.required));
});

test("post flow: required details are checked per goal", () => {
  const { missingDetails } = w();
  assert.deepEqual(missingDetails("event", { what: "Live muziek" }), ["Datum"]);
  assert.deepEqual(missingDetails("event", { what: "Live muziek", date: "2026-12-20" }), []);
  assert.deepEqual(missingDetails(undefined, {}), []);
});

test("post flow: the draft keeps variants, choice and the edited text", () => {
  const { emptyWizard, editedByCustomer, wizardTitle } = w();
  const d = emptyWizard("2026-12-06T10:00:00Z");
  assert.equal(d.step, 1);
  assert.deepEqual(d.platforms, ["instagram"]);
  const chosen = { ...d, variants: [{ caption: "A", hashtags: "#a" }], chosenVariant: 0, finalCaption: "A", finalHashtags: "#a" };
  assert.equal(editedByCustomer(chosen), false);
  assert.equal(editedByCustomer({ ...chosen, finalCaption: "A, aangepast" }), true);
  assert.equal(wizardTitle({ goal: "promo", details: { what: "2e pizza halve prijs" } }), "2e pizza halve prijs");
  assert.equal(wizardTitle({ goal: "mood", details: {} }), "Sfeer");
});

test("post flow: brand onboarding is needed until name, type and tone exist", () => {
  const { brandReady } = w();
  assert.equal(brandReady({ name: "Telepizza" }), false);
  assert.equal(brandReady({ name: "Telepizza", businessType: "restaurant", strategy: { tonePreset: "vriendelijk" } }), true);
  assert.equal(brandReady({ name: "Telepizza", industry: "Restaurant", strategy: { tonePreset: "speels" } }), true);
});
