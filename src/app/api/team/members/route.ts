import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, failure, HttpError, limited, recentSignIn, sameOrigin, workspace } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";

// Members and open invitations of the active workspace. Owners only.
//   GET     names (e-mail) and roles, for the Team page
//   DELETE  { userId } takes access away at once (every request checks the
//           membership again), or { inviteId } withdraws an open invitation.
// The owner cannot be removed here, so a workspace never loses its last owner.

const json = { headers: { "Cache-Control": "private, no-store" } };

export async function GET() {
  try {
    const { workspaceId, user } = await workspace(["OWNER"]);
    await limited("team:" + user.id, 30);
    const db = adminClient();
    const [{ data: members, error }, { data: invites, error: inviteError }] = await Promise.all([
      db.from("workspace_members").select("user_id,role,created_at").eq("workspace_id", workspaceId).order("created_at"),
      db.from("workspace_invites").select("id,email,role,expires_at").eq("workspace_id", workspaceId).eq("status", "pending").gt("expires_at", new Date().toISOString()),
    ]);
    if (error || inviteError) throw new HttpError(503, "Het team kon niet worden geladen.");
    const people = await Promise.all((members || []).map(async (m) => ({ userId: m.user_id as string, role: m.role as string, you: m.user_id === user.id, email: (await db.auth.admin.getUserById(m.user_id as string)).data?.user?.email || "onbekend" })));
    return NextResponse.json({ members: people, invites: (invites || []).map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expires_at })) }, json);
  } catch (e) {
    return failure(e);
  }
}

const input = z.union([z.object({ userId: z.string().uuid() }).strict(), z.object({ inviteId: z.string().uuid() }).strict()]);
export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace(["OWNER"]);
    await limited("team-remove:" + auth.user.id, 10);
    const body = input.parse(await request.json());
    const db = adminClient();
    if ("inviteId" in body) {
      const { data, error } = await db.from("workspace_invites").update({ status: "revoked" }).eq("id", body.inviteId).eq("workspace_id", auth.workspaceId).eq("status", "pending").select("id").maybeSingle();
      if (error) throw new HttpError(503, "De uitnodiging kon niet worden ingetrokken.");
      if (!data) throw new HttpError(404, "Deze uitnodiging bestaat niet meer.");
      await audit(auth.workspaceId, auth.user.id, "invite_revoked");
      return NextResponse.json({ ok: true }, json);
    }
    if (body.userId === auth.user.id) throw new HttpError(400, "Je kunt jezelf niet uit je eigen werkruimte halen.");
    await recentSignIn(auth);
    const { data, error } = await db.from("workspace_members").delete().eq("workspace_id", auth.workspaceId).eq("user_id", body.userId).neq("role", "OWNER").select("user_id").maybeSingle();
    if (error) throw new HttpError(503, "Het teamlid kon niet worden verwijderd.");
    if (!data) throw new HttpError(404, "Dit teamlid is niet gevonden of kan niet worden verwijderd.");
    await audit(auth.workspaceId, auth.user.id, "member_removed");
    return NextResponse.json({ ok: true }, json);
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag."));
    return failure(e);
  }
}
