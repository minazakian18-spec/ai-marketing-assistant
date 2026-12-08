import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, failure, limited, sameOrigin, HttpError } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { getGoogleReview } from "@/lib/server/google-business";
import { IMPROVE_STYLES, improveReviewReply, type ImproveStyle } from "@/lib/server/ai";
import { metered } from "@/lib/server/ai-usage";

type Context = { params: Promise<{ id: string }> };
const input = z.object({
  draft: z.string().trim().min(3).max(4096),
  style: z.enum(Object.keys(IMPROVE_STYLES) as [ImproveStyle, ...ImproveStyle[]]).optional(),
});

// "Verbeter met Mavix": improves the owner's own reply. A draft only; the
// review is read from Google on the server and nothing is posted.
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("reviews-ai:" + auth.user.id, 40);
    await limited("reviews-ai-ws:" + auth.workspaceId, 150);
    const body = input.parse(await request.json());
    const { id } = await params;
    const review = await getGoogleReview(auth.workspaceId, id);
    const { data } = await adminClient().from("business_profiles").select("data").eq("workspace_id", auth.workspaceId).maybeSingle();
    const ws = (data?.data || {}) as { profile?: Record<string, unknown>; review?: { settings?: { tone?: string; signature?: string } } };
    const text = await metered(
      auth,
      "review_reply",
      () => improveReviewReply({ reviewer: "", rating: review.rating, comment: review.comment }, body.draft, ws.profile || {}, ws.review?.settings || {}, body.style),
      request.headers.get("idempotency-key"),
    );
    return NextResponse.json({ text: text.slice(0, 4096) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Schrijf eerst een antwoord om te verbeteren."));
    return failure(e);
  }
}
