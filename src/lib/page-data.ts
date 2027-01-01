import { extraOff } from "./google-extras.ts";
import { DEFAULT_PERIOD, PERIOD_KEY, periodQuery, readPeriod, type Period } from "./dashboard-metrics.ts";
import { INBOX_VIEW_KEY, listUrl, startFolder } from "./inbox/channel-default.ts";

// What a page asks our API first, with exactly the same addresses. Pointing at
// a menu item fetches these ahead (components/menu-speed.ts). Only questions
// that change nothing; the server checks every one of them as always.
// Not here: anything that asks Google or Meta directly each time.
const status = (id: string) => "/api/integrations/" + id + "/status";
const DATA: Record<string, readonly string[]> = {
  "/social": ["/api/social/memory", "/api/social/insights"],
  "/calendar": ["/api/calendar"],
  "/reviews": ["/api/reviews/all", status("google_business")],
  "/ads": [status("google_ads")],
  "/seo": ["/api/seo/sites"],
  "/inzichten": ["/api/insights"],
  "/library": ["/api/library"],
  "/account/integraties": ["/api/integrations", ...["google_ads", "google_analytics", "google", "facebook"].filter((p) => !extraOff(p)).map(status)],
  "/agent": ["/api/agent/conversations"],
  "/beheer": ["/api/admin/workspaces", "/api/admin/applications", "/api/admin/media"],
};
/** The period chosen last time in this browser. */
export function savedPeriod(): Period {
  try {
    return readPeriod(window.localStorage.getItem(PERIOD_KEY)) ?? DEFAULT_PERIOD;
  } catch {
    return DEFAULT_PERIOD; // storage blocked
  }
}
export const dashboardUrl = (period: Period) => "/api/dashboard?" + periodQuery(period);

export function pageData(path: string): readonly string[] {
  if (path === "/dashboard") return [dashboardUrl(savedPeriod()), "/api/dashboard/preferences"];
  if (path === "/inbox") {
    try {
      return [listUrl(startFolder(window.localStorage.getItem(INBOX_VIEW_KEY)), "newest")];
    } catch {
      return [listUrl("all", "newest")];
    }
  }
  return DATA[path] || [];
}
