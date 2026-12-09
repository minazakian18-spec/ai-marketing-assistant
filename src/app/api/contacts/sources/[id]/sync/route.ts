import { NextResponse } from "next/server";
import { failure, HttpError, limited, sameOrigin, workspace } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { publicSource, SOURCE_COLUMNS, syncSource, tableError, type SourceRow } from "@/lib/server/contact-sync";

type Context = { params: Promise<{ id: string }> };

// "Nu synchroniseren": one sync right away, at most a few per minute.
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    const id = (await params).id;
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, "Bron niet gevonden.");
    await limited("contact-sync:" + auth.workspaceId, 6);
    const db = adminClient();
    const { data, error } = await db.from("contact_sources").select(SOURCE_COLUMNS).eq("workspace_id", auth.workspaceId).eq("id", id).maybeSingle();
    if (error) tableError(error);
    if (!data) throw new HttpError(404, "Bron niet gevonden.");
    if ((data as SourceRow).last_status === "running") throw new HttpError(409, "Deze bron wordt al gesynchroniseerd.");
    const result = await syncSource(data as SourceRow);
    const { data: fresh } = await db.from("contact_sources").select(SOURCE_COLUMNS).eq("id", id).single();
    return NextResponse.json({ result, source: publicSource(fresh as SourceRow) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return failure(e);
  }
}
