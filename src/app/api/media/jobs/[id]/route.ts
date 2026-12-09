import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { readJob } from "@/lib/server/media-jobs";

type Context = { params: Promise<{ id: string }> };

// One job; the open studio polls this, which also moves a video forward.
export async function GET(_request: Request, { params }: Context) {
  try {
    const auth = await workspace();
    await limited("media-job:" + auth.user.id, 120);
    const { id } = await params;
    return NextResponse.json({ job: await readJob(auth.workspaceId, id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
