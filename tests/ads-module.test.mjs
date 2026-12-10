import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Google Ads as one module with tabs (src/components/ads/ads-module.tsx).
// Numbers only come from Google Ads; without a working connection the tabs
// show plain empty states, never sample figures.

const mod = fs.readFileSync("src/components/ads/ads-module.tsx", "utf8");
const data = fs.readFileSync("src/components/ads/ads-data.tsx", "utf8");
const chart = fs.readFileSync("src/components/ads/ads-chart.tsx", "utf8");
const css = fs.readFileSync("src/app/ads-module.css", "utf8");

test("Google Ads: four tabs on /ads (Historie behind a link on Overzicht), the old ideas page redirects to its tab", () => {
  for (const [key, label] of [["overview", "Overzicht"], ["ideas", "Advertentie-ideeën"], ["campaigns", "Campagnes"], ["analysis", "Optimalisaties"]])
    assert.ok(mod.includes(`["${key}", "${label}"`), label);
  assert.ok(!mod.includes(`["history", "Historie"`), "Historie is no longer a tab");
  assert.ok(mod.includes(`href="/ads?tab=history"`), "Historie is reachable from Overzicht");
  assert.ok(mod.includes(`const shown: Tab = tab === "history" ? "overview" : tab;`), "Overzicht stays marked on Historie");
  assert.match(fs.readFileSync("src/app/(app)/ads/page.tsx", "utf8"), /<AdsModule \/>/);
  assert.match(fs.readFileSync("src/app/(app)/ads/ideeen/page.tsx", "utf8"), /redirect\("\/ads\?tab=ideas"\)/);
  assert.match(mod, /PageLayout/);
});

test("Google Ads: overview compares spend, clicks, conversions and cost per result with the previous period", () => {
  for (const label of ["Uitgaven", "Klikken", "Conversies", "Kosten per resultaat"]) assert.match(mod, new RegExp(`label: "${label}"`));
  assert.match(mod, /t\.o\.v\. vorige periode/);
  assert.match(mod, /Wat valt op/);
});

test("Google Ads: clean empty states per connection state, including waiting for Google's approval", () => {
  for (const s of ["demo", "disconnected", "choose", "reconnect", "approval"]) assert.ok(mod.includes(`${s}: { icon`), s);
  assert.match(mod, /Wacht op goedkeuring van Google/);
  assert.match(data, /wacht nog op toegang/, "matches the server's message for an unapproved developer token");
  assert.match(fs.readFileSync("src/lib/server/google-ads.ts", "utf8"), /Mavix wacht nog op toegang tot de Google Ads API/);
  assert.match(mod, /nooit voorbeeldcijfers/);
  assert.doesNotMatch(mod + data, /Math\.random|faker|sampleReport|mockReport/, "no invented numbers");
});

test("Google Ads: history chart has a period picker, metric choice, hover/focus tooltips and a table view", () => {
  assert.match(mod, /period\("12m"\)/);
  assert.match(mod, /Toon als tabel/);
  for (const m of ["Uitgaven", "Klikken", "Conversies", "Kosten per conversie", "CTR"]) assert.match(mod, new RegExp(`label: "${m}"`));
  assert.match(chart, /onFocus=/);
  assert.match(chart, /Math\.min\(24/, "columns at most 24px thick");
  assert.doesNotMatch(css, /linear-gradient|radial-gradient/);
});
