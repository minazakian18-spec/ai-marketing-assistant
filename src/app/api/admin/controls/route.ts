import { NextResponse } from "next/server";
import { z } from "zod";
import { failure, HttpError, limited, platformAdmin, sameOrigin } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { CONTROLS, isControl } from "@/lib/emergency";
import { emergencyRows, envControls, setControl } from "@/lib/server/emergency";

// Mafix staff only: emergency controls (src/lib/server/emergency.ts). Changing
// one needs two-step verification and a recent sign-in, and is audited.
const json = { headers: { "Cache-Control": "private, no-store" } };

export async function GET() {
  try {
    const { user } = await platformAdmin();
    await limited("admin:" + user.id, 60);
    const { ready, rows } = await emergencyRows(true);
    const env = envControls();
    return NextResponse.json({ ready, controls: CONTROLS.map((c) => ({ ...c, hosting: env.has(c.id), off: rows.filter((r) => r.control === c.id).map((r) => ({ scope: r.scope, reason: r.reason, at: r.disabled_at })) })) }, json);
  } catch (e) {
    return failure(e);
  }
}

const input = z.object({
  control: z.string().refine(isControl),
  off: z.boolean(),
  workspaceId: z.string().uuid().optional(),
  reason: z.string().trim().max(300).optional(),
});
export async function PUT(request: Request) {
  try {
    sameOrigin(request);
    const { user } = await platformAdmin({ sensitive: true });
    await limited("admin-write:" + user.id, 30);
    const body = input.parse(await request.json());
    if (!isControl(body.control)) throw new HttpError(400, "Onbekende schakelaar.");
    if (body.off && !body.reason) throw new HttpError(400, "Vul kort in waarom je dit uitzet.");
    await setControl(body.control, body.off, { scope: body.workspaceId, reason: body.reason, userId: user.id });
    const { error } = await adminClient().from("audit_logs").insert({ workspace_id: body.workspaceId || null, actor_id: user.id, event: `emergency_${body.off ? "off" : "on"}:${body.control}` });
    if (error) console.error(JSON.stringify({ event: "audit_failed", action: "emergency_control" }));
    console.warn(JSON.stringify({ event: "emergency_control_changed", control: body.control, off: body.off, workspace: !!body.workspaceId }));
    return NextResponse.json({ ok: true }, json);
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag."));
    return failure(e);
  }
}
