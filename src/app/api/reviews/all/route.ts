import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { listAllGoogleReviews } from "@/lib/server/google-business";

// All reviews of the selected location in one response (server walks Google's
// pages; short server cache). ?refresh=1 always reads Google again.
export async function GET(request: Request) {
  try {
    const auth = await workspace();
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    await limited("reviews-all:" + auth.workspaceId, force ? 20 : 120);
    return NextResponse.json(await listAllGoogleReviews(auth.workspaceId, force), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
