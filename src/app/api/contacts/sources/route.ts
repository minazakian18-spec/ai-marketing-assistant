import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, failure, HttpError, limited, sameOrigin, workspace } from "@/lib/server/access";
import { adminClient, appUrl } from "@/lib/server/supabase";
import { newPublicKey, publicSource, SOURCE_COLUMNS, tableError, type SourceRow } from "@/lib/server/contact-sync";
import { sheetRef, mavixFields } from "@/lib/contact-import";

// Contacten → Bronnen: list and link contact sources. A Google Sheet needs
// the customer's confirmation that they may use these contacts; a website
// form gets a public key for /api/contacts/intake.

const MAX_SOURCES = 10;
const field = z.enum(["", ...mavixFields] as [string, ...string[]]);
const input = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("google_sheet"),
    name: z.string().trim().min(1).max(60),
    url: z.string().trim().max(500),
    mapping: z.record(z.string().max(120), field),
    frequency: z.enum(["daily", "weekly"]).default("weekly"),
    permission: z.literal(true),
  }),
  z.object({
    kind: z.literal("webform"),
    name: z.string().trim().min(1).max(60),
    frequency: z.enum(["daily", "weekly"]).default("weekly"),
    newsletterFormId: z.string().uuid().optional(),
  }),
]);

export async function GET() {
  try {
    const auth = await workspace();
    const { data, error } = await adminClient().from("contact_sources").select(SOURCE_COLUMNS).eq("workspace_id", auth.workspaceId).order("created_at");
    if (error) tableError(error);
    return NextResponse.json({ sources: ((data || []) as SourceRow[]).map(publicSource), intake: appUrl() + "/api/contacts/intake" }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("contact-sources:" + auth.user.id, 20);
    const body = input.parse(await request.json());
    const db = adminClient();
    const { count, error: countError } = await db.from("contact_sources").select("id", { count: "exact", head: true }).eq("workspace_id", auth.workspaceId);
    if (countError) tableError(countError);
    if ((count || 0) >= MAX_SOURCES) throw new HttpError(400, `Je kunt maximaal ${MAX_SOURCES} bronnen koppelen.`);
    let row: Record<string, unknown>;
    if (body.kind === "google_sheet") {
      const ref = sheetRef(body.url);
      if (!ref) throw new HttpError(400, "Plak de link van een Google Sheet (docs.google.com/spreadsheets/…).");
      if (!Object.values(body.mapping).includes("email")) throw new HttpError(400, "Koppel minimaal één kolom aan E-mailadres.");
      row = { kind: "google_sheet", name: body.name, config: { ...ref, mapping: body.mapping }, frequency: body.frequency };
    } else {
      if (body.newsletterFormId) {
        const { data: form } = await db.from("newsletter_forms").select("id").eq("workspace_id", auth.workspaceId).eq("id", body.newsletterFormId).maybeSingle();
        if (!form) throw new HttpError(400, "Dit aanmeldformulier bestaat niet (meer).");
      }
      row = { kind: "webform", name: body.name, config: body.newsletterFormId ? { newsletterFormId: body.newsletterFormId } : {}, frequency: body.frequency, public_key: newPublicKey() };
    }
    // The first sync runs right away (the cron picks up next_sync_at = now).
    const { data, error } = await db
      .from("contact_sources")
      .insert({ ...row, workspace_id: auth.workspaceId, created_by: auth.user.id, next_sync_at: new Date().toISOString() })
      .select(SOURCE_COLUMNS)
      .single();
    if (error) tableError(error);
    await audit(auth.workspaceId, auth.user.id, "contact_source_created");
    return NextResponse.json({ source: publicSource(data as SourceRow) });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Controleer de gegevens van de bron. Bij een Google Sheet is je bevestiging nodig."));
    return failure(e);
  }
}
