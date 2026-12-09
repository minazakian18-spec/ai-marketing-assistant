import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { previewUrl } from "@/lib/server/library";

type Context = { params: Promise<{ id: string }> };

// Shows an image, video or voice-over from the Bibliotheek (post images, AI
// images, Video & Voice). Checks the session and workspace, then redirects
// to a signed URL valid for an hour. Used directly as src; never public.
export async function GET(_request: Request, { params }: Context) {
  try {
    const auth = await workspace();
    await limited("library-media:" + auth.user.id, 600);
    const { id } = await params;
    return NextResponse.redirect(await previewUrl(auth.workspaceId, id), { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    return failure(e);
  }
}
