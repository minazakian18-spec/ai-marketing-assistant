import "server-only";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { CONTROLS, isControl, type Control } from "../emergency";

// Server check of the emergency controls. Two sources, either one is enough:
//   1. MAFIX_EMERGENCY_OFF=ai,social   works without a database (hosting panel);
//   2. table emergency_controls        Beheer > Noodschakelaars, everywhere or
//                                      for one workspace, with audit trail.
// Fails safely: when the table cannot be read the action is refused. Only a
// table that does not exist yet (migration pending) counts as "nothing off".
// A whole workspace is stopped with access_status = suspended (access.ts).

type Row = { control: string; scope: string; reason: string; disabled_at: string };
const missing = (e: { code?: string }) => ["42P01", "PGRST205"].includes(e.code || "");
const TTL = 5_000;
let cache: { at: number; rows: Row[] } | null = null;

export class EmergencyError extends HttpError {
  constructor(public control: Control) {
    super(503, "Deze functie is tijdelijk uitgezet door Mafix. Er is niets verstuurd of gewijzigd.");
  }
}
const named = () => (process.env.MAFIX_EMERGENCY_OFF || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
/** "all", or a name Mafix does not know (a typing error in an emergency), switches everything off. */
export const envControls = () => (named().every(isControl) ? new Set(named().filter(isControl)) : new Set(CONTROLS.map((c) => c.id)));

export async function emergencyRows(fresh = false): Promise<{ ready: boolean; rows: Row[] }> {
  if (!fresh && cache && Date.now() - cache.at < TTL) return { ready: true, rows: cache.rows };
  const { data, error } = await adminClient().from("emergency_controls").select("control,scope,reason,disabled_at");
  if (error) {
    if (missing(error)) return { ready: false, rows: [] };
    console.error(JSON.stringify({ event: "emergency_controls_unreadable", code: error.code || "error" }));
    throw new HttpError(503, "Deze functie is tijdelijk niet beschikbaar. Probeer het later opnieuw.");
  }
  cache = { at: Date.now(), rows: (data || []) as Row[] };
  return { ready: true, rows: cache.rows };
}
export const clearEmergencyCache = () => {
  cache = null;
};

/** Throws when one of these controls is off, everywhere or for this workspace. */
export async function assertEnabled(controls: Control | Control[], workspaceId?: string | null) {
  const list = Array.isArray(controls) ? controls : [controls];
  const env = envControls();
  let off = list.find((c) => env.has(c));
  if (!off) {
    const { rows } = await emergencyRows();
    off = list.find((c) => rows.some((r) => r.control === c && (r.scope === "*" || (!!workspaceId && r.scope === workspaceId))));
  }
  if (off) {
    console.warn(JSON.stringify({ event: "emergency_control_refused", control: off }));
    throw new EmergencyError(off);
  }
}
export async function setControl(control: Control, off: boolean, o: { scope?: string; reason?: string; userId: string }) {
  if (!CONTROLS.some((c) => c.id === control)) throw new HttpError(400, "Onbekende schakelaar.");
  const scope = o.scope || "*";
  const table = adminClient().from("emergency_controls");
  const { error } = off
    ? await table.upsert({ control, scope, reason: (o.reason || "").slice(0, 300), disabled_by: o.userId, disabled_at: new Date().toISOString() }, { onConflict: "control,scope" })
    : await table.delete().eq("control", control).eq("scope", scope);
  clearEmergencyCache();
  if (error) throw new HttpError(503, missing(error) ? "De noodschakelaars zijn nog niet ingericht (database-migratie). Gebruik tot die tijd MAFIX_EMERGENCY_OFF bij de hosting." : "De schakelaar kon niet worden opgeslagen.");
}
/** Same check for background work: true = skip quietly (unreadable also counts as off). */
export async function isOff(controls: Control | Control[], workspaceId?: string | null) {
  try {
    await assertEnabled(controls, workspaceId);
    return false;
  } catch {
    return true;
  }
}
/** fetch() to a connected platform, refused while its control is off. Revoking access never goes through this. */
export async function platformFetch(control: Extract<Control, `integration:${string}`>, input: string | URL, init?: RequestInit) {
  await assertEnabled(control);
  return fetch(input, init);
}
