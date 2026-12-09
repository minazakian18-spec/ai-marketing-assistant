import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, failure, HttpError, sameOrigin, workspace } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { nextSync, publicSource, SOURCE_COLUMNS, tableError, type SourceRow } from "@/lib/server/contact-sync";

type Context = { params: Promise<{ id: string }> };
const sourceId = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, "Bron niet gevonden.");
  return id;
};

// Change the sync frequency or pause a source.
export async function PATCH(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    const id = sourceId((await params).id);
    const body = z.object({ frequency: z.enum(["daily", "weekly"]).optional(), active: z.boolean().optional() }).parse(await request.json());
    const patch: Record<string, unknown> = { ...body };
    // A new frequency counts from now; the next sync moves accordingly.
    if (body.frequency) patch.next_sync_at = nextSync(body.frequency);
    const { data, error } = await adminClient().from("contact_sources").update(patch).eq("workspace_id", auth.workspaceId).eq("id", id).select(SOURCE_COLUMNS).maybeSingle();
    if (error) tableError(error);
    if (!data) throw new HttpError(404, "Bron niet gevonden.");
    return NextResponse.json({ source: publicSource(data as SourceRow) });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Kies dagelijks of wekelijks."));
    return failure(e);
  }
}

// Unlinking stops syncing; contacts already added stay in Contacten.
export async function DELETE(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    const id = sourceId((await params).id);
    const { data, error } = await adminClient().from("contact_sources").delete().eq("workspace_id", auth.workspaceId).eq("id", id).select("id").maybeSingle();
    if (error) tableError(error);
    if (!data) throw new HttpError(404, "Bron niet gevonden.");
    await audit(auth.workspaceId, auth.user.id, "contact_source_deleted");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
