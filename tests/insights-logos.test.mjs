import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Inzichten: the platform logo of the real data source next to section
// titles; never in tabs or table rows; Mavix's own data has no logo.

test("PlatformLogo: one reusable component, sources mapped to platforms, Mavix data without logo", () => {
  const src = fs.readFileSync("src/components/platform-logo.tsx", "utf8");
  for (const [k, v] of [["search", "search_console"], ["reviews", "google_reviews"], ["instagram", "instagram"], ["\"Google Ads\"", "google_ads"], ["\"Google Analytics\"", "google_analytics"]]) assert.match(src, new RegExp(k + ': "' + v + '"'));
  assert.doesNotMatch(src, /activity:|email:/, "activity and e-mail via Mavix are Mavix's own data");
  assert.match(fs.readFileSync("src/components/brand-icon.tsx", "utf8"), /google_analytics: siGoogleanalytics/);
});

test("logos sit next to section titles of Inzichten, not in the tab bar", () => {
  assert.match(fs.readFileSync("src/components/insights/channel-tabs.tsx", "utf8"), /<PlatformLogo brand="google_ads"[^]*Google Ads\s*<\/h2>/);
  assert.match(fs.readFileSync("src/components/insights/channel-tabs.tsx", "utf8"), /<PlatformLogo brand="google_reviews"/);
  assert.match(fs.readFileSync("src/components/insights/google-analytics.tsx", "utf8"), /<PlatformLogo brand="google_analytics"/);
  assert.match(fs.readFileSync("src/components/research/marketing-results.tsx", "utf8"), /<PlatformLogo brand=\{sourceBrand\(b\.id\)\}/);
  const page = fs.readFileSync("src/app/(app)/inzichten/page.tsx", "utf8");
  const nav = page.slice(page.indexOf("<nav"), page.indexOf("</nav>"));
  assert.doesNotMatch(nav, /PlatformLogo|BrandIcon/);
});
