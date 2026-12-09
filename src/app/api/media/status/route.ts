import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { creditStatus } from "@/lib/server/media-credits";
import { higgsfieldConfigured } from "@/lib/server/higgsfield";
import { elevenConfigured } from "@/lib/server/elevenlabs";
import { mergeAvailable } from "@/lib/server/media-merge";

// Credits and readiness for Video and Voice Studio. No keys or amounts in
// USD: members see their credits, whether the studio is on and why not.
export async function GET() {
  try {
    const auth = await workspace();
    await limited("media-status:" + auth.user.id, 60);
    const credits = await creditStatus(auth.workspaceId);
    return NextResponse.json(
      { credits, video: higgsfieldConfigured(), voice: elevenConfigured(), merge: mergeAvailable() },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
