import { NextResponse } from "next/server";
import { workspace, failure, limited, sameOrigin, audit } from "@/lib/server/access";
import { cancelJob, publicJob } from "@/lib/server/media-jobs";

type Context = { params: Promise<{ id: string }> };

// Only while the provider has not started; credits go back in full.
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("media-cancel:" + auth.user.id, 20);
    const { id } = await params;
    const job = await cancelJob({ workspaceId: auth.workspaceId, userId: auth.user.id }, id);
    await audit(auth.workspaceId, auth.user.id, "media_job_cancelled").catch(() => {});
    return NextResponse.json({ job: await publicJob(job) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
