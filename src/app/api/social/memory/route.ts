import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, failure, limited, sameOrigin, audit, HttpError } from "@/lib/server/access";
import { memoryView, setGoal } from "@/lib/server/content-memory";
import { CONTENT_GOALS } from "@/lib/content-memory";

const headers = { "Cache-Control": "private, no-store" };
const input = z.object({ goal: z.enum(CONTENT_GOALS.map((g) => g.id) as [string, ...string[]]) });

// Mafix memory: goal, what Mafix learned and "Resultaat met Mafix".
export async function GET() {
  try {
    const auth = await workspace();
    await limited("memory:" + auth.user.id, 30);
    return NextResponse.json(await memoryView(auth.workspaceId), { headers });
  } catch (e) {
    return failure(e);
  }
}

// Change the content goal; owners and admins only.
export async function PUT(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER", "ADMIN"]);
    await limited("memory-goal:" + auth.user.id, 20);
    const { goal } = input.parse(await request.json().catch(() => ({})));
    await setGoal(auth.workspaceId, goal as (typeof CONTENT_GOALS)[number]["id"]).catch(() => {
      throw new HttpError(503, "Je doel kon nu niet worden opgeslagen. Probeer het later opnieuw.");
    });
    await audit(auth.workspaceId, auth.user.id, "content_goal_changed").catch(() => {});
    return NextResponse.json({ ok: true, goal }, { headers });
  } catch (e) {
    return failure(e);
  }
}
