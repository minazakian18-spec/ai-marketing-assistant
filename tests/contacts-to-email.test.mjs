import test from "node:test";
import assert from "node:assert/strict";
import { audienceForFilter } from "../src/lib/contact-data.ts";
import { audienceCounts, audienceLabel } from "../src/lib/email-wizard.ts";

test("a Contacts filter becomes the audience the e-mail wizard understands", () => {
  assert.equal(audienceForFilter("Vaste klanten"), "VIP klanten");
  assert.equal(audienceForFilter("Nieuw"), "Nieuwe klanten");
  assert.equal(audienceForFilter("Lunchclub"), "Lunchclub", "an own segment keeps its name");
  assert.equal(audienceForFilter("tag:Terras"), "tag:Terras");
  assert.equal(audienceForFilter("all"), "Alle contacten");
  assert.equal(audienceForFilter("none"), "Alle contacten");
  assert.equal(audienceForFilter(undefined), "Alle contacten");
});

test("the wizard counts the handed-over own segment the same way Contacts does", () => {
  const c = (email, group, status, tags = []) => ({ id: email, firstName: "", lastName: "", email, group, tags, status: "Ingeschreven", source: "manual", createdAt: "", newsletter: { subscriberId: email, status, source: "form" } });
  const contacts = [c("a@x.nl", "Lunchclub", "subscribed"), c("b@x.nl", "Lunchclub", "pending"), c("c@x.nl", "Anders", "subscribed", ["Terras"])];
  assert.deepEqual(audienceCounts(audienceForFilter("Lunchclub"), contacts), { optIn: 1, withoutOptIn: 1 });
  assert.deepEqual(audienceCounts(audienceForFilter("tag:Terras"), contacts), { optIn: 1, withoutOptIn: 0 });
  assert.equal(audienceLabel(audienceForFilter("Lunchclub")), "Lunchclub");
});
