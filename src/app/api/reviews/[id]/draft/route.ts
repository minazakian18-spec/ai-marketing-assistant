import { NextResponse } from "next/server";
import { workspace, failure, limited, sameOrigin, audit, HttpError } from "@/lib/server/access";
import { clearDraft } from "@/lib/server/review-cache";
import { REVIEW_ID } from "@/lib/reviews/google";

type Context = { params: Promise<{ id: string }> };

// "Overslaan": removes a reply Mavix prepared for approval. Nothing changes on Google.
export async function DELETE(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("reviews-draft:" + auth.workspaceId, 120);
    const { id } = await params;
    if (!REVIEW_ID.test(id)) throw new HttpError(400, "Ongeldige review.");
    await clearDraft(auth.workspaceId, id);
    await audit(auth.workspaceId, auth.user.id, "review_draft_skipped");
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
