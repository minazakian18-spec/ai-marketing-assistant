import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, sameOrigin, limited, failure, HttpError } from "@/lib/server/access";
import { generateIdeas } from "@/lib/server/ai";
import { metered } from "@/lib/server/ai-usage";
import { aiConfigured } from "@/lib/server/openai";
import { storedProfile } from "@/lib/server/stored-profile";
import { ideaMoments } from "@/lib/studio-board";

const input = z.object({
  count: z.number().int().min(3).max(8).default(6),
  existing: z.array(z.string().trim().max(160)).max(40).default([]),
  /** E-mail wizard, step 3: subjects for one e-mail of this type (src/lib/email-wizard.ts). */
  email: z.object({ type: z.string().trim().min(1).max(80), goal: z.string().trim().max(400) }).optional(),
});

// Content Studio → Ideeën: new ideas from the stored Brand Hub, the season
// and upcoming Dutch holidays. One AI call (metered as content_ideas).
// Returns suggestions only; the browser saves the ones the owner keeps.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("ai:" + auth.user.id, 30);
    await limited("ai-ws:" + auth.workspaceId, 60);
    const body = input.parse(await request.json());
    if (!aiConfigured()) throw new HttpError(503, "AI-generatie is nog niet geconfigureerd. Er zijn geen ideeën gemaakt.");
    const profile = await storedProfile(auth.workspaceId);
    // Dates in Dutch time, so "upcoming" matches the customer's calendar.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
    const m = ideaMoments(new Date(today + "T12:00:00"));
    const moments = { today, season: m.season, occasions: m.occasions.map((o) => ({ name: o.name, date: o.date })) };
    const ideas = await metered(auth, "content_ideas", () => generateIdeas(profile, moments, body.existing, body.count, body.email), request.headers.get("idempotency-key"));
    return NextResponse.json({ ideas, moments }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag voor ideeën."));
    return failure(e);
  }
}
