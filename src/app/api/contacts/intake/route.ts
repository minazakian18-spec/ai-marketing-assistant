import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, limited } from "@/lib/server/access";
import { adminClient, appUrl } from "@/lib/server/supabase";
import { evidenceFrom, FORM_COLUMNS, ipHash, subscribe, type NewsletterForm } from "@/lib/server/newsletter";
import { tableError } from "@/lib/server/contact-sync";

// Public endpoint for the customer's own website contact form (Contacten →
// Bronnen → Websiteformulier). Accepts JSON (fetch, CORS) or a plain HTML form
// post. Submissions wait in contact_source_items until the source syncs.
// Marketing consent only counts through a linked Mafix newsletter form (with
// its consent text and, when set, double opt-in); without it the contact is
// stored as "Niet bevestigd" and receives no campaigns.

const input = z.object({
  source: z.string().regex(/^[A-Za-z0-9_-]{24,64}$/),
  email: z.string().trim().email().max(254),
  name: z.string().trim().max(160).optional(),
  first_name: z.string().trim().max(80).optional(),
  last_name: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(120).optional(),
  consent: z.enum(["on", "yes", "true", "1"]).or(z.literal(true)).optional(),
  website: z.string().max(200).optional(),
  page: z.string().max(500).optional(),
  redirect: z.string().max(500).optional(),
});

const cors = (origin: string | null): Record<string, string> =>
  origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } : {};

/** Only back to the website the form was posted from: this address is no open redirect for others. */
function safeReturn(target: string | undefined, from: string | null) {
  try {
    const to = new URL(target || "");
    const site = (h: string) => h.toLowerCase().replace(/^www\./, "");
    return to.protocol === "https:" && !to.username && !to.password && site(to.host) === site(new URL(from || "").host) ? to.toString() : null;
  } catch {
    return null;
  }
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: cors(request.headers.get("origin")) });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const json = (request.headers.get("content-type") || "").includes("application/json");
  let redirect: string | null = null;
  const reply = (ok: boolean, status = 200) =>
    json
      ? NextResponse.json({ ok }, { status, headers: { ...cors(origin), "Cache-Control": "no-store" } })
      : NextResponse.redirect(ok && redirect ? redirect : new URL("/nieuwsbrief/status?s=" + (ok ? "received" : "error"), appUrl()), 303);
  try {
    if (Number(request.headers.get("content-length") || 0) > 20_000) return reply(false, 413);
    let raw: Record<string, unknown>;
    try {
      raw = json ? await request.json() : Object.fromEntries(await request.formData());
    } catch {
      return reply(false, 400);
    }
    const parsed = input.safeParse(raw);
    if (!parsed.success) return reply(false, 400);
    const body = parsed.data;
    redirect = safeReturn(body.redirect, origin && origin !== "null" ? origin : request.headers.get("referer"));
    const evidence = evidenceFrom(request, body.page || null);
    await limited("contact-intake-ip:" + (ipHash(evidence.ip) || "unknown"), 10);
    const db = adminClient();
    const { data: source, error } = await db.from("contact_sources").select("id,workspace_id,config,active").eq("public_key", body.source).eq("kind", "webform").maybeSingle();
    if (error) tableError(error);
    if (!source || !source.active) return reply(false, 404);
    await limited("contact-intake:" + source.id, 120);
    // Bots fill the hidden field: answer as if it worked, store nothing.
    if (body.website) return reply(true);
    const [first, ...rest] = (body.name || "").split(/\s+/).filter(Boolean);
    const consent = !!body.consent;
    const { error: insertError } = await db.from("contact_source_items").insert({
      source_id: source.id,
      workspace_id: source.workspace_id,
      email: body.email,
      first_name: (body.first_name || first || "").slice(0, 80) || null,
      last_name: (body.last_name || rest.join(" ")).slice(0, 80) || null,
      phone: body.phone || null,
      company: body.company || null,
      marketing_consent: consent,
    });
    if (insertError) throw insertError;
    const formId = (source.config as { newsletterFormId?: string })?.newsletterFormId;
    if (consent && formId) {
      const { data: form } = await db.from("newsletter_forms").select(FORM_COLUMNS).eq("id", formId).eq("active", true).maybeSingle();
      // Consent is recorded by the newsletter flow (evidence, double opt-in).
      if (form) await subscribe(form as NewsletterForm, { email: body.email, name: body.name || [body.first_name, body.last_name].filter(Boolean).join(" ") }, evidence).catch(() => null);
    }
    return reply(true);
  } catch (e) {
    if (e instanceof HttpError && e.status === 429) return reply(false, 429);
    console.error(JSON.stringify({ event: "contact_intake_failed", code: e instanceof HttpError ? e.status : (e as { code?: string })?.code || "error" }));
    return reply(false, 503);
  }
}
