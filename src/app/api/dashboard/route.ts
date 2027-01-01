import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { insights } from "@/lib/server/insights";
import { reportPeriod } from "@/lib/server/report-period";

// Dashboard cards and their source details share one measured read with
// Insights. ?from=&to= asks for the chosen period; without it the answer is
// the same as the one of Insights.
export async function GET(request: Request) {
  try {
    const auth = await workspace();
    const now = Date.now();
    const period = reportPeriod(new URL(request.url).searchParams, now);
    await limited("dashboard:" + auth.user.id, 20);
    return NextResponse.json(await insights(auth.workspaceId, now, period), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}
