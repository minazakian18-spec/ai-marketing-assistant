import { NextResponse } from "next/server";
import { z } from "zod";
import { failure, HttpError, limited, sameOrigin, workspace } from "@/lib/server/access";
import { previewSheet } from "@/lib/server/contact-sync";
import { sheetRef } from "@/lib/contact-import";

// Step 1 of linking a Google Sheet: read its columns so the customer can map
// them. Only docs.google.com links are accepted; Mavix builds the export URL.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("contact-sheet-preview:" + auth.user.id, 10);
    const { url } = z.object({ url: z.string().trim().max(500) }).parse(await request.json());
    const ref = sheetRef(url);
    if (!ref) throw new HttpError(400, "Plak de link van een Google Sheet (docs.google.com/spreadsheets/…).");
    return NextResponse.json(await previewSheet(ref.sheetId, ref.gid), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Plak de link van een Google Sheet."));
    return failure(e);
  }
}
