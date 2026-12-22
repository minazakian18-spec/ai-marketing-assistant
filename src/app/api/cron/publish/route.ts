import { NextResponse } from "next/server";
import { dryRunReviewReplies, pickWorkflows, runScheduled } from "@/lib/server/automation";
import { runGoogleHealth } from "@/lib/server/google-health";
import { cronAuthorized, cronSlot } from "@/lib/server/cron-auth";
import { isOff } from "@/lib/server/emergency";
import { syncDueReviews } from "@/lib/server/review-cache";
import { advanceDueJobs } from "@/lib/server/media-jobs";
import { runWeeklyInsights } from "@/lib/server/weekly-insights";

// Planner: call every 5 minutes (Hostinger cron) with
// "Authorization: Bearer <CRON_SECRET>". Publishes due posts and campaigns
// that have an explicit automation permission; posts more than 6 hours late
// are never published on their own but become "Gemist" (post now / plan again).
// Google connections are health-checked at most once a day per workspace.
// Cached Google reviews older than 30 minutes are refreshed (a few per run).
// Open Video Studio jobs are checked (backup for webhooks and the open page).
// On Monday morning each workspace gets its weekly overview (weekly-insights.ts).
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  if (await isOff("jobs")) return NextResponse.json({ paused: true });
  try {
    const url = new URL(request.url);
    // ?dryRun=reviews: what Auto Reply would do, without AI, Google writes or records.
    if (url.searchParams.get("dryRun") === "reviews") return NextResponse.json(await dryRunReviewReplies());
    // ?workflows=a,b: run only these automations (e.g. reviews apart from social publishing).
    const only = url.searchParams.get("workflows");
    const workflows = pickWorkflows(only);
    if (!(await cronSlot("automation:" + (only ? [...workflows].sort().join(",") : "all")))) return NextResponse.json({ skipped: true });
    // A job limited to some automations skips the shared housekeeping unless
    // it asks for it (&housekeeping=1); without ?workflows everything runs.
    const skip = !!only && url.searchParams.get("housekeeping") !== "1";
    const google = skip ? { googleChecks: 0 } : await runGoogleHealth().catch(() => ({ googleChecks: 0 }));
    const reviewsSynced = skip ? 0 : await syncDueReviews().catch(() => 0);
    const mediaJobs = skip ? 0 : await advanceDueJobs().catch(() => 0);
    const weeklyInsights = skip ? 0 : await runWeeklyInsights().catch(() => 0);
    return NextResponse.json({ ...(await runScheduled(Date.now(), 5, workflows)), ...google, reviewsSynced, mediaJobs, weeklyInsights });
  } catch {
    console.error(JSON.stringify({ event: "publish_cron_failed" }));
    return NextResponse.json({ error: "Mislukt." }, { status: 503 });
  }
}
export const GET = POST;
