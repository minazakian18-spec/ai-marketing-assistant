import { NextResponse } from "next/server";
import { z } from "zod";
import { failure, HttpError, limited, sameOrigin, workspace } from "@/lib/server/access";
import { metered } from "@/lib/server/ai-usage";
import { aiConfigured } from "@/lib/server/openai";
import { analyzeContacts } from "@/lib/server/ai";
import { MAX_AI_CONTACTS } from "@/lib/contact-analysis";

// "Analyseer contacten": the browser sends pseudonymised features only
// (analysisFeatures in src/lib/contact-analysis.ts: index, day counts, source,
// segment, tags, opt-in). Names, e-mail addresses and phone numbers never
// leave the browser for this. Metered as one "contact_analysis" action.
// Duplicates and incomplete contacts are found without AI, in the browser.

const feature = z.object({
  i: z.number().int().min(0).max(MAX_AI_CONTACTS),
  days_since_added: z.number().int().min(0).max(100000).nullable(),
  days_since_activity: z.number().int().min(0).max(100000).nullable(),
  source: z.string().max(60),
  segment: z.string().max(60).nullable(),
  tags: z.array(z.string().max(40)).max(20),
  has_company: z.boolean(),
  marketing_opt_in: z.boolean(),
});

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("ai:" + auth.user.id, 30);
    await limited("ai-ws:" + auth.workspaceId, 60);
    const { contacts } = z.object({ contacts: z.array(feature).min(1).max(MAX_AI_CONTACTS) }).parse(await request.json());
    if (!aiConfigured()) throw new HttpError(503, "AI is nog niet geconfigureerd. Mavix gebruikt de indeling op basis van regels.");
    const analysis = await metered(auth, "contact_analysis", () => analyzeContacts(contacts), request.headers.get("idempotency-key"));
    return NextResponse.json({ analysis }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige contactgegevens voor de analyse."));
    return failure(e);
  }
}
