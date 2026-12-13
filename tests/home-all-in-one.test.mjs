import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TOOL_PRICES, CHECKED, ALSO_IN_MAVIX } from "../src/lib/tool-prices.ts";

// Homepage "Alles in één werkruimte": only verified prices, with the check
// date in the code, no total and no "cheaper" claim.
test("only verified tools, each with an official source and a price", () => {
  assert.deepEqual(TOOL_PRICES.map((t) => t.tool), ["Buffer Essentials", "Brevo Starter", "ChatGPT Plus"]);
  for (const t of TOOL_PRICES) {
    assert.match(t.source, /^https:\/\/(buffer\.com|www\.brevo\.com|chatgpt\.com)\//);
    assert.match(t.price, /^[$€]\d+ per (kanaal per )?maand$/);
  }
  assert.equal(CHECKED, "13 december 2026");
  assert.ok(ALSO_IN_MAVIX.length >= 3);
  const src = fs.readFileSync("src/lib/tool-prices.ts", "utf8");
  assert.match(src, /Checked on 13 December 2026/);
});

test("no total and no cheaper claim on the homepage", () => {
  const s = fs.readFileSync("src/components/marketing/home-sections.tsx", "utf8");
  const start = s.indexOf("export function HomeAllInOne");
  const block = s.slice(start, s.indexOf("export function HomePricing"));
  assert.ok(start > 0);
  assert.doesNotMatch(block, /voor minder|goedkoper|bespaar|totaal|reduce\(/i);
  assert.match(block, /exclusief btw/);
  assert.match(block, /bekeken op \{CHECKED\}/);
  assert.match(fs.readFileSync("src/app/(marketing)/page.tsx", "utf8"), /<HomeAllInOne \/>\s*<HomePricing \/>/);
});
