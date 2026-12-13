import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TOOL_PRICES, CHECKED, ALSO_IN_MAFIX, TOOLS_TOTAL_EUR, USD_TO_EUR } from "../src/lib/tool-prices.ts";
import { PLANS } from "../src/lib/plans.ts";

// Homepage "Alles in één werkruimte": every tool has a source, a logo and a
// monthly euro amount; the total is computed, not typed.
test("every tool has a source, a logo and a monthly price", () => {
  assert.ok(TOOL_PRICES.length >= 6);
  for (const t of TOOL_PRICES) {
    assert.match(t.source, /^https:\/\//);
    assert.ok(t.monthlyEur > 0);
    assert.ok("icon" in t.logo || /^#[0-9A-F]{6}$/i.test(t.logo.color));
  }
  assert.equal(CHECKED, "13 december 2026");
  assert.ok(USD_TO_EUR > 0 && USD_TO_EUR < 1.5);
  assert.match(fs.readFileSync("src/lib/tool-prices.ts", "utf8"), /Checked on 13 December 2026/);
});

test("total is the sum of the tools and above the Growth price", () => {
  const sum = Math.round(TOOL_PRICES.reduce((s, t) => s + t.monthlyEur, 0));
  assert.equal(TOOLS_TOTAL_EUR, sum);
  assert.ok(TOOLS_TOTAL_EUR > PLANS.growth.monthlyPrice);
  assert.ok(ALSO_IN_MAFIX.length >= 1);
});

test("homepage block names VAT and the check date", () => {
  const s = fs.readFileSync("src/components/marketing/home-sections.tsx", "utf8");
  const block = s.slice(s.indexOf("export function HomeAllInOne"), s.indexOf("export function HomePricing"));
  assert.match(block, /exclusief btw/);
  assert.match(block, /bekeken op \{CHECKED\}/);
  assert.match(fs.readFileSync("src/app/(marketing)/page.tsx", "utf8"), /<HomeAllInOne \/>\s*<HomePricing \/>/);
});
