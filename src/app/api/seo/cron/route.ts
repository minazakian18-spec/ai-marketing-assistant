import { NextResponse, after } from "next/server";
import { cronAuthorized, cronSlot } from "@/lib/server/cron-auth";
import { isOff } from "@/lib/server/emergency";
import { dueSites, runScan, startScan } from "@/lib/server/seo";

// Scheduled SEO scans. Called by an external scheduler (for example a
// Hostinger cron job) with "Authorization: Bearer <CRON_SECRET>". Starts at
// most 3 due scans per call; they run one after another after the response.
export async function POST(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "Niet toegestaan." }, { status: 401 });
  if (await isOff("jobs")) return NextResponse.json({ paused: true });
  if (!(await cronSlot("seo"))) return NextResponse.json({ skipped: true });
  const started: string[] = [];
  for (const site of await dueSites(3)) {
    try {
      started.push(await startScan(site.workspace_id, site.id, null, "scheduled"));
    } catch (e) {
      console.warn(JSON.stringify({ event: "seo_cron_skipped", code: (e as { status?: number }).status || "error" }));
    }
  }
  after(async () => {
    for (const id of started) await runScan(id);
  });
  return NextResponse.json({ started: started.length });
}