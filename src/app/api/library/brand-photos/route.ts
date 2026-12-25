import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, failure, HttpError, limited, sameOrigin, workspace } from "@/lib/server/access";
import { moveBrandPhotos, restoreBrandPhotos } from "@/lib/server/brand-photos";

// Brand Hub pictures from the workspace document to the Bibliotheek ("move")
// or back into the document ("restore"). Only on a click by an owner or
// admin, for their own workspace. Safe to run more than once.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("library-migrate:" + auth.user.id, 5);
    const { action } = z.object({ action: z.enum(["move", "restore"]) }).parse(await request.json());
    const result = action === "move" ? await moveBrandPhotos({ workspaceId: auth.workspaceId, userId: auth.user.id }) : await restoreBrandPhotos(auth.workspaceId);
    await audit(auth.workspaceId, auth.user.id, action === "move" ? "brand_photos_moved" : "brand_photos_restored").catch(() => {});
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag."));
    return failure(e);
  }
}
