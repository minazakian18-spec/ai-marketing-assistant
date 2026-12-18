import test from "node:test";
import assert from "node:assert/strict";
import { STARTACTIE, startactieEligible, startactieEnabled } from "../src/lib/promo.ts";

test("startactie: 90 dagen gratis bij maandbetaling", () => {
  assert.equal(STARTACTIE.trialDays, 90);
});

test("startactie alleen voor nieuwe klanten en uit te zetten", () => {
  assert.equal(startactieEligible(0, true), true);
  assert.equal(startactieEligible(1, true), false);
  assert.equal(startactieEligible(0, false), false);
  assert.equal(startactieEnabled({ STARTACTIE_ENABLED: "0" }), false);
  assert.equal(startactieEnabled({}), true);
});

test("actieprijs: 3 maanden gratis, daarna de reguliere maandprijs", async () => {
  const { startactiePrice, STARTACTIE_LABEL } = await import("../src/lib/promo.ts");
  assert.deepEqual(startactiePrice(69), { freeMonths: 3, normal: 69 });
  assert.equal(startactiePrice(49.95).normal, 49.95);
  assert.equal(STARTACTIE_LABEL, "3 maanden gratis");
});
