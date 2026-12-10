import { workspace, sameOrigin, limited, failure, HttpError } from "@/lib/server/access";
import { NextResponse } from "next/server";
import { generateEmail, type EmailRequest } from "@/lib/providers/email-mock";
import { generateEmailText } from "@/lib/server/ai";
import { metered } from "@/lib/server/ai-usage";
import { storedProfile } from "@/lib/server/stored-profile";
import type { Profile } from "@/lib/types";
import { aiConfigured } from "@/lib/server/openai";
import { inventedClaims } from "@/lib/email-wizard";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);

// Same architecture as /api/generate/instagram: OpenAI on the server, the
// stored Brand Hub profile as context, a draft as result. Nothing is sent.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("ai:" + auth.user.id, 30);
    await limited("ai-ws:" + auth.workspaceId, 60);
    let body: EmailRequest;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400, "Ongeldige aanvraag.");
    }
    if (!body?.prompt?.trim() || body.prompt.length > 2000) throw new HttpError(400, "Beschrijf in een paar woorden waar de e-mail over gaat.");
    const profile = await storedProfile(auth.workspaceId);
    const req: EmailRequest = { ...body, profile: profile as unknown as Profile, variant: Number(body.variant) || 0 };
    if (!aiConfigured()) {
      if (process.env.ENABLE_DEMO_AI === "true" && process.env.NODE_ENV !== "production") return NextResponse.json(await generateEmail(req));
      throw new HttpError(503, "AI-generatie is nog niet geconfigureerd. Er is geen content gegenereerd.");
    }
    const campaign = await metered(
      auth,
      "content_email",
      () =>
        generateEmail(req, {
          generate: () =>
            generateEmailText(
              {
                kind: req.kind,
                instruction: req.prompt,
                audience: req.audience,
                product: req.product,
                offer: req.offer,
                tone: req.tone,
                length: req.length,
                cta: req.cta,
                goal: typeof req.goal === "string" ? req.goal.slice(0, 400) : undefined,
                code: typeof req.code === "string" ? req.code.slice(0, 40) : undefined,
                useDescription: !!req.useWebsite,
                variant: req.variant,
                language: oneOf(req.language, ["nl", "en"] as const),
                address: oneOf(req.address, ["je", "u"] as const),
                emoji: oneOf(req.emoji, ["geen", "weinig"] as const),
                eventInfo: text(req.eventInfo, 300),
                contact: text(req.contact, 200),
                deadline: text(req.deadline, 40),
                sender: text(req.sender, 80),
                extra: text(req.extra, 600),
              },
              profile,
            ),
        }),
      request.headers.get("idempotency-key"),
    );
    // One generation per click. Prices, percentages or codes the owner did not
    // give are not removed silently but returned as warnings to check.
    const p = profile as Record<string, unknown>;
    const warnings = inventedClaims([campaign.subject, campaign.preview, campaign.body, campaign.cta].join(" "), [req.prompt, req.offer, req.product, req.code, req.extra, req.deadline, req.contact, req.eventInfo, req.cta, p.offers, p.products, p.description, p.name].map((x) => (typeof x === "string" ? x : "")));
    return NextResponse.json({ ...campaign, warnings }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
