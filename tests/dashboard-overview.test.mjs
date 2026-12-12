import { activeCampaignCounts } from "../src/lib/insights.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { monthToDate, unavailableState } from "../src/lib/dashboard-overview.ts";

test("a running month is compared with the same days of last month, not the whole month", () => {
  const now = new Date(2026, 11, 10, 12, 0); // 10 december, noon
  const t = (y, m, d, h = 9) => new Date(y, m, d, h).getTime();
  const times = [
    t(2026, 11, 2), t(2026, 11, 9), // this month so far: 2
    t(2026, 10, 3), t(2026, 10, 10, 9), // last month, up to the 10th at noon: 2
    t(2026, 10, 10, 15), t(2026, 10, 25), // last month after the cut-off: not counted
  ];
  assert.deepEqual(monthToDate(times, now), { value: 2, previous: 2 });
});

test("a missing number says why: not connected, a choice to make, or a hiccup", () => {
  assert.equal(unavailableState(undefined).stateTitle, "Niet gekoppeld");
  assert.equal(unavailableState({ id: "search", source: "", title: "", available: false, href: "/x", reason: "Koppel Google Search Console om klikken te zien." }).stateTitle, "Niet gekoppeld");
  assert.deepEqual(unavailableState({ id: "search", source: "", title: "", available: false, href: "/seo", reason: "Kies in SEO Intelligence welke property bij je website hoort." }), { stateTitle: "Keuze nodig", cta: "Kiezen" });
  assert.equal(unavailableState({ id: "search", source: "", title: "", available: false, href: "/x", reason: "Search Console gaf nu geen gegevens terug." }).stateTitle, "Tijdelijk niet beschikbaar");
});

test("the typed reasonCode from /api/insights wins over the reason text", () => {
  const block = (reasonCode, reason = "") => ({ id: "search", source: "", title: "", available: false, href: "/x", reasonCode, reason });
  assert.equal(unavailableState(block("not_connected", "Bekijk de actuele status.")).stateTitle, "Niet gekoppeld");
  assert.equal(unavailableState(block("selection_required")).stateTitle, "Keuze nodig");
  assert.deepEqual(unavailableState(block("permission_missing")), { stateTitle: "Toestemming nodig", cta: "Toestemming geven" });
  assert.equal(unavailableState(block("expired")).stateTitle, "Opnieuw verbinden");
  assert.equal(unavailableState(block("access_lost")).cta, "Opnieuw verbinden");
  assert.equal(unavailableState(block("quota")).stateTitle, "Limiet bereikt");
  assert.equal(unavailableState(block("temporary", "Koppel iets")).stateTitle, "Tijdelijk niet beschikbaar");
});

test("the typed source status takes precedence over legacy wording", () => {
  const block = { available: false, reason: "Koppel opnieuw.", reasonCode: "temporary" };
  assert.equal(unavailableState(block).stateTitle, "Tijdelijk niet beschikbaar");
  assert.equal(unavailableState({ ...block, reasonCode: "permission_missing" }).stateTitle, "Toestemming nodig");
});

test("campaign cards and insights count only distinct open campaigns and independent scheduled mail", () => {
  const campaigns = ["open", "closed", "empty"].map((id) => ({ id }));
  const posts = [{ campaignId: "open", status: "draft" }, { campaignId: "closed", status: "published" }];
  const emails = [{ campaignId: "open", status: "scheduled" }, { status: "scheduled" }, { status: "sent" }];
  assert.deepEqual(activeCampaignCounts(campaigns, posts, emails), { openCampaigns: 1, scheduledEmails: 1, total: 2 });
});
