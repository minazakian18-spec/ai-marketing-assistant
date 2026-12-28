import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GOOGLE_EXTRAS, extraOff } from "../src/lib/google-extras.ts";
import * as d from "../src/lib/dashboard-layout.ts";

// Google Ads and Analytics stay out of the app and the privacy pages until
// their scopes are part of the Google verification (src/lib/google-extras.ts).
const read = (f) => fs.readFileSync(f, "utf8");

test("switched-off Google services cannot be connected, status and disconnect stay", () => {
  assert.equal(extraOff("google_ads"), !GOOGLE_EXTRAS);
  assert.equal(extraOff("google_analytics"), !GOOGLE_EXTRAS);
  assert.equal(extraOff("google_business"), false);
  const route = read("src/app/api/integrations/[provider]/[action]/route.ts");
  assert.equal(route.match(/extraOff\(route\.provider\) && !\["status", "disconnect"\]/g)?.length, 2);
});

test("dashboard: no Ads or Analytics blocks on screen, saved choices are kept", () => {
  const saved = d.normalizeLayout({ order: ["website", "overview", "ads"], hidden: [], kpis: ["visitors", "rating", "adspend"] });
  assert.ok(saved.order.includes("website"));
  assert.deepEqual(saved.kpis, ["visitors", "rating", "adspend"]);
  if (GOOGLE_EXTRAS) return;
  for (const id of ["website", "sources", "pages", "ads"]) assert.ok(!d.visibleBlocks(saved).includes(id), id);
  assert.deepEqual(d.shownKpis(saved), ["rating"]);
  assert.ok(d.visibleBlocks(d.DEFAULT_LAYOUT).includes("search"));
});

test("privacy: both pages list the two scopes only when switched on, contact is the Mafix address", () => {
  assert.match(read("src/app/(marketing)/privacy/page.tsx"), /\{GOOGLE_EXTRAS && \(/);
  assert.equal(read("src/app/(marketing)/en/privacy/page.tsx").match(/\.\.\.\(GOOGLE_EXTRAS \?/g)?.length, 2);
  assert.match(read("src/lib/legal.ts"), /privacyEmail: "info@mafix\.nl"/);
});
