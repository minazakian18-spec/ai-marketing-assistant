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

test("actieprijs: 10% korting in centen afgerond, 3 maanden gratis", async () => {
  const { startactiePrice, STARTACTIE_LABEL } = await import("../src/lib/promo.ts");
  assert.deepEqual(startactiePrice(69), { freeMonths: 3, discounted: 62.1, normal: 69, untilMonth: 12 });
  assert.equal(startactiePrice(29).discounted, 26.1);
  assert.equal(startactiePrice(119).discounted, 107.1);
  assert.equal(startactiePrice(49.95).discounted, 44.96);
  assert.equal(STARTACTIE_LABEL, "3 maanden gratis + 10% korting eerste jaar");
});
