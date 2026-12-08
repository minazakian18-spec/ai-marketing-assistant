import { test } from "node:test";
import assert from "node:assert/strict";
import { ADS_KNOWLEDGE, IDEA_FOCUS, adsIdeasValid, conversionValuesValid, isStale, knowledgeFor } from "../src/lib/ads-knowledge.ts";

test("knowledge: unique ids, official Google sources, checked dates", () => {
  const ids = ADS_KNOWLEDGE.map((k) => k.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const k of ADS_KNOWLEDGE) {
    assert.match(k.url, /^https:\/\/support\.google\.com\//);
    assert.ok(!Number.isNaN(Date.parse(k.checked)));
  }
  assert.equal(isStale({ checked: "2026-12-08" }, Date.parse("2027-01-01")), false);
  assert.equal(isStale({ checked: "2026-01-01" }, Date.parse("2027-01-01")), true);
});

test("knowledge: every focus retrieves entries of its own topics", () => {
  for (const f of Object.keys(IDEA_FOCUS)) {
    const list = knowledgeFor(f);
    assert.ok(list.length > 0, f);
    assert.ok(list.every((k) => IDEA_FOCUS[f].topics.includes(k.topic)));
  }
});

test("saved ideas and conversion values are validated", () => {
  assert.equal(adsIdeasValid(undefined), true);
  assert.equal(adsIdeasValid([{ id: "a", status: "concept", idea: { title: "X" } }]), true);
  assert.equal(adsIdeasValid([{ id: "a", status: "live", idea: { title: "X" } }]), false);
  assert.equal(conversionValuesValid({ Reservering: 40 }), true);
  assert.equal(conversionValuesValid({ Reservering: -1 }), false);
});
