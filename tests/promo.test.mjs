import test from "node:test";
import assert from "node:assert/strict";
import { STARTACTIE, startactieEligible, startactieEnabled } from "../src/lib/promo.ts";

test("startactie: 90 dagen gratis en 10% korting over het eerste jaar", () => {
  assert.equal(STARTACTIE.trialDays, 90);
  assert.equal(STARTACTIE.percentOff, 10);
  assert.equal(STARTACTIE.discountMonths, 12);
});

test("startactie alleen voor nieuwe klanten en uit te zetten", () => {
  assert.equal(startactieEligible(0, true), true);
  assert.equal(startactieEligible(1, true), false);
  assert.equal(startactieEligible(0, false), false);
  assert.equal(startactieEnabled({ STARTACTIE_ENABLED: "0" }), false);
  assert.equal(startactieEnabled({}), true);
});
