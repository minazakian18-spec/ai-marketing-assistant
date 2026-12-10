import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { adsOptimizations } from "../src/lib/ads-optimizations.ts";

// Google Ads › Optimalisaties: fixed rules on the account's own numbers. Every
// item names what, the data basis, why, an action and a limitation; nothing
// is invented and nothing is changed in Google Ads.

const t = (o = {}) => ({ cost: 0, clicks: 0, impressions: 0, conversions: 0, value: 0, ...o });
const camp = (id, o) => ({ id, name: "Campagne " + id, status: "ENABLED", type: "SEARCH", dailyBudget: 10, ...t(o) });

test("rules: waste, low CTR, best performer, rising CPA and search terms; each item complete", () => {
  const r = {
    current: t({ cost: 400, clicks: 300, impressions: 9000, conversions: 10 }),
    previous: t({ cost: 200, clicks: 200, impressions: 7000, conversions: 10 }),
    campaigns: [camp("a", { cost: 100, clicks: 60, impressions: 1500, conversions: 0 }), camp("b", { cost: 60, clicks: 40, impressions: 900, conversions: 6 }), camp("c", { cost: 240, clicks: 20, impressions: 5000, conversions: 4 }), { ...camp("d", { cost: 500, conversions: 0 }), status: "PAUSED" }],
    searchTerms: [{ term: "gratis pizza", ...t({ cost: 30, clicks: 12 }) }, { term: "pizza bezorgen", ...t({ cost: 50, clicks: 20, conversions: 4 }) }],
  };
  const items = adsOptimizations(r);
  const ids = items.map((i) => i.id);
  assert.ok(ids.includes("waste-a"), "spends without conversions");
  assert.ok(!ids.includes("waste-d"), "paused campaigns are left alone");
  assert.ok(ids.includes("ctr-c"), "0.4% CTR on 5,000 impressions");
  assert.ok(ids.includes("best-b"), "lowest cost per conversion");
  assert.ok(ids.includes("cpa-up"), "€40 vs €20 per conversion");
  assert.ok(ids.includes("terms"));
  assert.match(items.find((i) => i.id === "terms").basis, /gratis pizza/);
  assert.doesNotMatch(items.find((i) => i.id === "terms").basis, /pizza bezorgen/);
  for (const i of items) for (const k of ["title", "basis", "why", "action", "limitation"]) assert.ok(i[k] && i[k].length > 10, i.id + " " + k);
  assert.equal(items[0].level, "high", "most important first");
});

test("no conversions measured: one clear item about measuring, no waste claims; quiet account: nothing", () => {
  const r = { current: t({ cost: 80, clicks: 50, impressions: 2000 }), previous: t(), campaigns: [camp("a", { cost: 80, clicks: 50, impressions: 2000 })], searchTerms: [{ term: "x", ...t({ cost: 20, clicks: 9 }) }] };
  assert.deepEqual(adsOptimizations(r).map((i) => i.id), ["no-conversions"]);
  assert.deepEqual(adsOptimizations({ current: t(), previous: t(), campaigns: [], searchTerms: [] }), []);
});

test("ad texts: headlines over 30 and descriptions over 90 characters are dropped, never cut off", async () => {
  const src = fs.readFileSync("src/lib/server/ads-ideas.ts", "utf8");
  assert.match(src, /headlines: fitting\(x\?\.headlines, 15, 30\)/);
  assert.match(src, /descriptions: fitting\(x\?\.descriptions, 4, 90\)/);
  const ui = fs.readFileSync("src/components/ads/ads-module.tsx", "utf8");
  for (const tab of ["Overzicht", "Advertentie-ideeën", "Campagnes", "Optimalisaties"]) assert.ok(ui.includes(`"${tab}"`), tab);
  assert.ok(fs.readFileSync("src/components/ads/ads-ideas.tsx", "utf8").includes("brief }"), "the brief goes with the request");
});
