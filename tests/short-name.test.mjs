import test from "node:test";
import assert from "node:assert/strict";
import { shortName } from "../src/lib/short-name.ts";

test("lange naam: tweede naam wordt letter met punt", () => {
  assert.equal(shortName("Telepizza Amsterdam"), "Telepizza A.");
  assert.equal(shortName("Bakkerij van der Berg"), "Bakkerij V. D. B.");
});
test("korte naam blijft heel", () => {
  assert.equal(shortName("De Korenaar"), "De Korenaar");
  assert.equal(shortName("  Mafix  "), "Mafix");
});
