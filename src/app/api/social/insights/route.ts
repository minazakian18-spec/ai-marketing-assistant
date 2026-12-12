import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { socialInsights } from "@/lib/server/social-insights";

// Live social numbers from Meta for the Social media page (no storage, no estimates).
export async function GET(request: Request) {
  try {
    const auth = await workspace();
    await limited("social-insights:" + auth.user.id, 20);
    const fresh = new URL(request.url).searchParams.get("vernieuwen") === "1";
    return NextResponse.json(await socialInsights(auth.workspaceId, { fresh }), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
