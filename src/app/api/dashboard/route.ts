import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { insights } from "@/lib/server/insights";

// Dashboard cards and their source details share one measured read with Insights.
export async function GET() {
  try {
    const auth = await workspace();
    await limited("dashboard:" + auth.user.id, 20);
    return NextResponse.json(await insights(auth.workspaceId), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}
