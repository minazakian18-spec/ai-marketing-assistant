import { NextResponse } from "next/server";
import { workspace, failure } from "@/lib/server/access";
import { sentCampaignStats } from "@/lib/server/email-campaigns";

// E-mail overview: per sent campaign the number of recipients, opens and
// clicks, counted from the provider's delivery events (never estimated).
export async function GET() {
  try {
    const auth = await workspace();
    return NextResponse.json({ items: await sentCampaignStats(auth.workspaceId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
