import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "./supabase";
import { HttpError, NoAccessError } from "./access";
import { mutateWorkspace, readWorkspace } from "./workspace-store";
import { accessState, MISSED_EMAIL, MISSED_POST, plannedBefore } from "../access-state";
import type { Post } from "../types";
import type { EmailCampaign } from "../email-model";

// Access for everything that runs without a signed-in customer (scheduler,
// webhooks, public forms) and the administrator's access decisions.

/**
 * The workspaces of `ids` that have access right now, with the moment the
 * current access started (null = always had it). Fails closed: when the check
 * itself fails nothing is open.
 */
export async function openWorkspaces(ids: string[], now = Date.now()): Promise<Map<string, { since: number | null }>> {
  const open = new Map<string, { since: number | null }>();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await adminClient().from("workspaces").select("id,access_status,access_until,access_from").in("id", unique.slice(i, i + 100)).is("deleted_at", null);
    if (error) {
      console.error(JSON.stringify({ event: "access_check_failed", code: error.code || "error" }));
      return new Map();
    }
    for (const w of data || []) if (accessState(w, now) === "active") open.set(w.id as string, { since: w.access_from ? Date.parse(w.access_from as string) : null });
  }
  return open;
}
export const hasAccess = async (workspaceId: string) => (await openWorkspaces([workspaceId])).has(workspaceId);
export async function requireAccess(workspaceId: string) {
  if (!(await hasAccess(workspaceId))) throw new NoAccessError();
}
/** Only the rows of workspaces with access. */
export async function withAccess<T extends { workspace_id: string }>(rows: T[]) {
  const open = await openWorkspaces(rows.map((r) => r.workspace_id));
  return rows.filter((r) => open.has(r.workspace_id));
}

/**
 * Everything still planned before `before` becomes "Gemist" and is never sent
 * later. Nothing is removed. `why`: the last known cause per item, if any.
 * Returns what was marked.
 */
export async function markMissed(workspaceId: string, before: number, why?: (ids: string[]) => Promise<Map<string, string>>) {
  type Doc = { posts?: Post[]; email?: { campaigns?: EmailCampaign[] } };
  const late = <T extends { id: string; status: string; date?: string }>(items: T[] | undefined) => (items || []).filter((i) => plannedBefore(i, before)).map((i) => i.id);
  const seen = (await readWorkspace(workspaceId)) as Doc;
  const ids = [...late(seen.posts), ...late(seen.email?.campaigns)];
  if (!ids.length) return { posts: [], campaigns: [] };
  const causes = why ? await why(ids).catch(() => new Map<string, string>()) : new Map<string, string>();
  const reason = (text: string, id: string) => text + (causes.get(id) ? " Oorzaak: " + causes.get(id) : "");
  return mutateWorkspace(workspaceId, (raw) => {
    const d = raw as Doc;
    const at = new Date().toISOString();
    return {
      data: {
        ...raw,
        ...(d.posts ? { posts: d.posts.map((p) => (plannedBefore(p, before) ? { ...p, status: "failed" as const, failureReason: reason(MISSED_POST, p.id) } : p)) } : {}),
        ...(d.email?.campaigns ? { email: { ...d.email, campaigns: d.email.campaigns.map((c) => (plannedBefore(c, before) ? { ...c, status: "blocked" as const, reason: reason(MISSED_EMAIL, c.id), updatedAt: at } : c)) } } : {}),
      },
      result: { posts: late(d.posts), campaigns: late(d.email?.campaigns) },
    };
  });
}

export type AccessDecision = "approved" | "rejected" | "suspended";
const REFUSED: Record<string, [number, string]> = {
  access_admin_only: [403, "Alleen de beheerder kan toegang wijzigen."],
  admin_workspace: [409, "Je eigen beheeraccount houdt altijd toegang."],
  invalid_until: [400, "Kies een einddatum in de toekomst."],
  owner_via_workspace: [409, "De toegang van de eigenaar regel je bij de klant zelf."],
  not_found: [404, "Deze klant bestaat niet."],
};
function refuse(error: { message?: string; code?: string }): never {
  const known = Object.entries(REFUSED).find(([k]) => error.message?.includes(k));
  if (known) throw new HttpError(...known[1]);
  console.error(JSON.stringify({ event: "access_change_failed", code: error.code || "error" }));
  throw new HttpError(503, "De toegang kon niet worden aangepast. Is de database bijgewerkt?");
}

/**
 * Gives, refuses or withdraws access. `session` is the administrator's own
 * signed-in connection: the database itself checks who is asking
 * (set_workspace_access), so the service role cannot do this.
 */
export async function setWorkspaceAccess(session: SupabaseClient, workspaceId: string, status: AccessDecision, until: string | null) {
  const { data, error } = await session.rpc("set_workspace_access", { p_workspace: workspaceId, p_status: status, p_until: until });
  if (error) refuse(error);
  const resumed = !!(data as { resumed?: boolean } | null)?.resumed;
  // The scheduler also skips anything planned before access_from, so a failure here never sends an old item.
  if (resumed) await markMissed(workspaceId, Date.now()).catch(() => console.error(JSON.stringify({ event: "access_mark_missed_failed" })));
  return { resumed };
}
export async function setMemberAccess(session: SupabaseClient, workspaceId: string, userId: string, status: AccessDecision) {
  const { error } = await session.rpc("set_member_access", { p_workspace: workspaceId, p_user: userId, p_status: status });
  if (error) refuse(error);
}
