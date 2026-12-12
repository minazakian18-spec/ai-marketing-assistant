import { NextResponse } from "next/server";
import { workspace, failure, limited, sameOrigin, HttpError } from "@/lib/server/access";
import { cleanVideoInput, estimateVideo, estimateVoice, voiceInputError, type VoiceInput } from "@/lib/server/media-jobs";
import { mediaSettings } from "@/lib/server/media-credits";
import { issueVideoQuote } from "@/lib/server/media-quote";

// Expected credits before anything starts. Never final: the job reserves
// this amount (or a safe maximum) and settles afterwards.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("media-estimate:" + auth.user.id, 40);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.kind === "video") {
      const input = cleanVideoInput((body.input as Record<string, unknown>) || {});
      const e = await estimateVideo(input);
      return NextResponse.json({ credits: e.credits, reserve: e.reserveCredits, basis: e.basis, final: false, ...issueVideoQuote(auth.workspaceId, auth.user.id, input, e.reserveCredits) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (body.kind === "voice") {
      const i = (body.input || {}) as VoiceInput;
      const err = voiceInputError(i);
      if (err) throw new HttpError(400, err);
      const e = estimateVoice(i, await mediaSettings());
      return NextResponse.json({ credits: e.credits, reserve: e.reserveCredits, basis: e.basis, final: false }, { headers: { "Cache-Control": "no-store" } });
    }
    throw new HttpError(400, "Ongeldige aanvraag.");
  } catch (e) {
    return failure(e);
  }
}
