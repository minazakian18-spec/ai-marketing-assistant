import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, sameOrigin, limited, failure, HttpError } from "@/lib/server/access";
import { metered } from "@/lib/server/ai-usage";
import { storedProfile } from "@/lib/server/stored-profile";
import { aiConfigured } from "@/lib/server/openai";
import { generatePostVariants } from "@/lib/server/post-variants";
import { POST_GOALS, missingDetails, type PostGoal } from "@/lib/post-wizard";

// Step 4 of the post flow: three caption variants in one AI call (counts as
// one Instagram text). The Brand Hub is read on the server.
const input = z.object({
  goal: z.enum(POST_GOALS.map((g) => g.id) as [PostGoal, ...PostGoal[]]),
  details: z.record(z.string(), z.string().max(1000)).default({}),
});

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN", "MEMBER"]);
    await limited("ai:" + auth.user.id, 30);
    const body = input.parse(await request.json());
    const missing = missingDetails(body.goal, body.details);
    if (missing.length) throw new HttpError(400, "Vul eerst in: " + missing.map((m) => m.replace(/[?]$/, "")).join(", "));
    if (!aiConfigured()) throw new HttpError(503, "AI-teksten zijn nog niet ingesteld. Er is niets gemaakt.");
    const profile = await storedProfile(auth.workspaceId);
    const variants = await metered(auth, "content_instagram", () => generatePostVariants(profile, body.goal, body.details), request.headers.get("idempotency-key"));
    if (!variants.length) throw new HttpError(502, "Mavix kon nu geen tekst maken. Probeer het opnieuw.");
    return NextResponse.json({ variants }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag."));
    return failure(e);
  }
}
