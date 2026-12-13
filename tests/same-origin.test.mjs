import test from "node:test";
import assert from "node:assert/strict";
import { originAllowed } from "../src/lib/origin.ts";

const base = { appUrl: "https://mavix.webbo-solutions.nl", production: true };

test("requests from the site's own domains pass", () => {
  assert.ok(originAllowed("https://mavix.webbo-solutions.nl", { ...base, host: "0.0.0.0:3000" }));
  assert.ok(originAllowed("https://mafix.nl", { ...base, host: "mafix.nl" }));
  assert.ok(originAllowed("https://www.mafix.nl", { ...base, host: "www.mafix.nl" }));
  assert.ok(originAllowed("https://mafix.nl", { ...base, host: "x", extra: "https://mafix.nl, https://www.mafix.nl" }));
});

test("other websites, missing origin and odd hosts are refused", () => {
  assert.equal(originAllowed("https://evil.example", { ...base, host: "mafix.nl" }), false);
  assert.equal(originAllowed(null, { ...base, host: "mafix.nl" }), false);
  assert.equal(originAllowed("http://mafix.nl", { ...base, host: "mafix.nl" }), false);
  assert.equal(originAllowed("https://a.b", { ...base, host: "a.b/evil" }), false);
});
