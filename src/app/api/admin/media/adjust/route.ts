import { NextResponse } from "next/server";
import { platformAdmin, failure, limited, sameOrigin, audit, HttpError } from "@/lib/server/access";
import { adjustCredits } from "@/lib/server/media-credits";

// Correct a workspace's media credits (goodwill, a failed job the provider
// still charged, a test). Logged in the credit ledger and the audit log.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const { user } = await platformAdmin({ sensitive: true });
    await limited("admin-media-adjust:" + user.id, 20);
    const body = (await request.json().catch(() => ({}))) as { workspaceId?: string; amount?: number; note?: string };
    if (!/^[0-9a-f-]{36}$/.test(String(body.workspaceId))) throw new HttpError(400, "Kies een werkruimte.");
    const note = String(body.note || "").trim();
    if (note.length < 3) throw new HttpError(400, "Geef een korte reden op.");
    const balance = await adjustCredits({ workspaceId: String(body.workspaceId), amount: Number(body.amount), note, actor: user.id });
    await audit(String(body.workspaceId), user.id, "media_credits_adjusted").catch(() => {});
    return NextResponse.json({ balance }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
