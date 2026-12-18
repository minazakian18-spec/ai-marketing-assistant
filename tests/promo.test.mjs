import test from "node:test";
import assert from "node:assert/strict";
import { STARTACTIE, startactieEligible, startactieEnabled } from "../src/lib/promo.ts";

test("startactie: 90 dagen gratis bij jaarbetaling", () => {
  assert.equal(STARTACTIE.trialDays, 90);
});

test("startactie alleen voor nieuwe klanten en uit te zetten", () => {
  assert.equal(startactieEligible(0, true), true);
  assert.equal(startactieEligible(1, true), false);
  assert.equal(startactieEligible(0, false), false);
  assert.equal(startactieEnabled({ STARTACTIE_ENABLED: "0" }), false);
  assert.equal(startactieEnabled({}), true);
});

test("startactie vermeldt de jaarperiode", async () => {
  const { STARTACTIE_LABEL } = await import("../src/lib/promo.ts");
  assert.equal(STARTACTIE_LABEL, "3 maanden gratis bij jaarbetaling voor nieuwe klanten");
});

test("de losse proefmaand duurt precies 30 dagen", async () => {
  const { freeTrialEnd } = await import("../src/lib/promo.ts");
  assert.equal(freeTrialEnd(new Date("2026-01-01T00:00:00.000Z")), "2026-01-31T00:00:00.000Z");
});
