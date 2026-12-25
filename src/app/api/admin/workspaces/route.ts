import { NextResponse } from "next/server";
import { z } from "zod";
import { platformAdmin, failure, limited, sameOrigin, HttpError } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { closeApplications } from "@/lib/server/applications";
import { setMemberAccess, setWorkspaceAccess } from "@/lib/server/workspace-access";
import { accessState, endOfDay, lastDay } from "@/lib/access-state";
import { billingState, PLANS } from "@/lib/billing-state";
import { DIAG_PREFIX } from "@/lib/server/webhook-diagnostics";

// Private beta administration (Mafix staff only, public.platform_admins):
// list workspaces and give, refuse or withdraw access or set an AI quota. No customer content
// is returned: names, status, owner e-mail and this month's token count.

const monthStart = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};

export async function GET() {
  try {
    const { user } = await platformAdmin();
    await limited("admin:" + user.id, 60);
    const db = adminClient();
    const { data: spaces, error } = await db
      .from("workspaces")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new HttpError(503, "Werkruimtes konden niet worden geladen.");
    const ids = (spaces || []).map((s) => s.id as string);
    const none = Promise.resolve({ data: [] as Record<string, unknown>[] });
    const [{ data: members }, { data: usage }, { data: subs }, { data: conns }, { data: audit }, { data: diagnostics }, invoiceRows] = await Promise.all([
      ids.length ? db.from("workspace_members").select("workspace_id,user_id,role,access_status").in("workspace_id", ids) : none,
      ids.length ? db.from("ai_usage").select("workspace_id,input_tokens,output_tokens,cost_micro_usd").gte("created_at", monthStart()).in("workspace_id", ids).limit(50000) : none,
      ids.length ? db.from("subscriptions").select("workspace_id,plan,status").in("workspace_id", ids) : none,
      ids.length ? db.from("integration_connections").select("workspace_id,provider,status").in("workspace_id", ids) : none,
      // Recent administrative and billing events (event names only, no content).
      db.from("audit_logs").select("workspace_id,event,created_at").order("created_at", { ascending: false }).limit(120),
      db.from("audit_logs").select("event,created_at").is("workspace_id", null).ilike("event", DIAG_PREFIX + "%").order("created_at", { ascending: false }).limit(25),
      // Open or overdue invoices per workspace (empty until the migration ran).
      ids.length ? db.from("workspace_invoices").select("workspace_id,status").in("workspace_id", ids).in("status", ["open", "overdue"]) : none,
    ]);
    const unpaid = (wsId: string) => ((invoiceRows as { data: { workspace_id: string }[] | null }).data || []).filter((i) => i.workspace_id === wsId).length;
    const owners = (members || []).filter((m) => m.role === "OWNER");
    const emails = new Map<string, string>();
    // One owner per workspace, ten questions at a time.
    const first = owners.filter((o, i) => owners.findIndex((x) => x.workspace_id === o.workspace_id) === i);
    for (let i = 0; i < first.length; i += 10)
      await Promise.all(first.slice(i, i + 10).map(async (o) => {
        const { data } = await db.auth.admin.getUserById(o.user_id as string);
        if (data?.user?.email) emails.set(o.workspace_id as string, data.user.email);
      }));
    const tokens = new Map<string, number>();
    const costs = new Map<string, number>();
    for (const u of usage || []) costs.set(u.workspace_id as string, (costs.get(u.workspace_id as string) || 0) + Number(u.cost_micro_usd || 0));
    for (const u of usage || []) tokens.set(u.workspace_id as string, (tokens.get(u.workspace_id as string) || 0) + (u.input_tokens as number) + (u.output_tokens as number));
    return NextResponse.json(
      {
        workspaces: (spaces || []).map((s) => ({
          id: s.id,
          name: s.name,
          state: accessState(s),
          lastDay: s.access_until ? lastDay(s.access_until as string) : null,
          /** Invited colleagues who still wait for approval. */
          pendingMembers: (members || []).filter((m) => m.workspace_id === s.id && m.access_status === "pending").length,
          aiLimit: s.ai_monthly_token_limit,
          priceCents: (s as { monthly_price_cents?: number | null }).monthly_price_cents ?? null,
          plan: ((subs || []).find((x) => x.workspace_id === s.id) as { plan?: string | null } | undefined)?.plan || null,
          unpaidInvoices: unpaid(s.id as string),
          createdAt: s.created_at,
          ownerEmail: emails.get(s.id as string) || null,
          tokensThisMonth: tokens.get(s.id as string) || 0,
          // Real model cost this month (USD), for Mafix administrators only.
          costUsdThisMonth: Math.round((costs.get(s.id as string) || 0) / 10_000) / 100,
          billing: billingState(((subs || []).find((x) => x.workspace_id === s.id) as Parameters<typeof billingState>[0]) || null),
          integrations: {
            connected: (conns || []).filter((c) => c.workspace_id === s.id && c.status === "connected").map((c) => c.provider as string),
            attention: (conns || []).filter((c) => c.workspace_id === s.id && ["reconnect_required", "permission_missing", "error", "selection_required"].includes(c.status as string)).map((c) => c.provider as string),
          },
        })),
        audit: (audit || []).filter((a) => !String(a.event).startsWith(DIAG_PREFIX)).slice(0, 40).map((a) => ({ workspace: (spaces || []).find((s) => s.id === a.workspace_id)?.name || null, event: a.event, at: a.created_at })),
        // Meta webhook diagnostics (no workspace, no content): administrators only.
        webhookDiagnostics: (diagnostics || []).map((d) => ({ event: String(d.event).slice(DIAG_PREFIX.length), at: d.created_at })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}

const input = z.object({
  id: z.string().uuid(),
  /** Access: give (also to change the last day), refuse or withdraw. */
  status: z.enum(["approved", "rejected", "suspended"]).optional(),
  /** Last day with access (Dutch date); null or absent = no end date. */
  lastDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)).nullable().optional(),
  /** An invited colleague. */
  member: z.object({ userId: z.string().uuid(), status: z.enum(["approved", "rejected", "suspended"]) }).optional(),
  aiLimit: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  /** Monthly price in cents for this customer (null = plan price). */
  priceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  /** Manual plan: null = beta (no plan). Stripe subscriptions are changed in Stripe. */
  plan: z.enum(PLANS).nullable().optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function PATCH(request: Request) {
  try {
    sameOrigin(request);
    const { user, db: session } = await platformAdmin();
    await limited("admin-write:" + user.id, 30);
    const body = input.parse(await request.json());
    if (body.member) {
      await setMemberAccess(session, body.id, body.member.userId, body.member.status);
      return NextResponse.json({ ok: true });
    }
    if (body.status) {
      const { resumed } = await setWorkspaceAccess(session, body.id, body.status, body.status === "approved" && body.lastDay ? endOfDay(body.lastDay) : null);
      // Only bookkeeping: the decision itself is already made and recorded.
      if (resumed || body.status === "rejected") await closeApplications(body.id, body.status === "rejected" ? "rejected" : "approved", user.id).catch(() => console.error(JSON.stringify({ event: "close_applications_failed" })));
      return NextResponse.json({ ok: true });
    }
    const change: Record<string, unknown> = {};
    if (body.aiLimit !== undefined) change.ai_monthly_token_limit = body.aiLimit;
    if (body.priceCents !== undefined) change.monthly_price_cents = body.priceCents;
    if (body.note !== undefined) change.admin_note = body.note || null;
    const db = adminClient();
    if (body.plan !== undefined) {
      const { data: sub } = await db.from("subscriptions").select("provider_subscription_id").eq("workspace_id", body.id).maybeSingle();
      if (sub?.provider_subscription_id) throw new HttpError(409, "Dit abonnement loopt via Stripe. Wijzig het plan in Stripe; de wijziging komt dan vanzelf hier.");
      const { error: subError } = await db
        .from("subscriptions")
        .upsert({ workspace_id: body.id, plan: body.plan, status: body.plan ? "active" : "incomplete", billing_interval: body.plan ? "month" : null, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" });
      if (subError) throw new HttpError(503, "Het abonnement kon niet worden opgeslagen.");
      await db.from("audit_logs").insert({ workspace_id: body.id, actor_id: user.id, event: "plan_set_" + (body.plan || "beta") });
      if (!Object.keys(change).length) return NextResponse.json({ ok: true });
    }
    if (!Object.keys(change).length) throw new HttpError(400, "Geen wijziging opgegeven.");
    const { data, error } = await db.from("workspaces").update(change).eq("id", body.id).is("deleted_at", null).select("id").maybeSingle();
    if (error) throw new HttpError(503, "Opslaan is niet gelukt.");
    if (!data) throw new HttpError(404, "Werkruimte niet gevonden.");
    await db.from("audit_logs").insert({ workspace_id: body.id, actor_id: user.id, event: body.aiLimit !== undefined ? "ai_limit_changed" : body.priceCents !== undefined ? "price_changed" : "admin_note_changed" });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Ongeldige aanvraag."));
    return failure(e);
  }
}
