import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, sameOrigin, limited, failure, HttpError } from "@/lib/server/access";
import { generateMediaScript } from "@/lib/server/ai";
import { metered } from "@/lib/server/ai-usage";
import { aiConfigured } from "@/lib/server/openai";
import { storedProfile } from "@/lib/server/stored-profile";

const input = z.object({
  kind: z.enum(["voiceover", "video"]),
  brief: z.string().trim().min(3).max(1000),
  seconds: z.number().int().min(3).max(120),
  language: z.enum(["nl", "en"]),
});

// A voice-over script or a video prompt, written by Mavix' AI with the Brand
// Hub as context. Counts as one AI text (the existing text credits), not as
// media credits: no video or audio is made here.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("ai:" + auth.user.id, 30);
    await limited("ai-ws:" + auth.workspaceId, 60);
    const body = input.parse(await request.json());
    if (!aiConfigured()) throw new HttpError(503, "AI-teksten zijn nog niet ingericht. Schrijf de tekst zelf; dat werkt gewoon.");
    const profile = await storedProfile(auth.workspaceId);
    const text = await metered(auth, "media_script", () => generateMediaScript(body.kind, body.brief, body.seconds, body.language, profile), request.headers.get("idempotency-key"));
    return NextResponse.json({ text: text.trim().slice(0, 5000) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Beschrijf in een paar woorden waar de tekst over gaat."));
    return failure(e);
  }
}
