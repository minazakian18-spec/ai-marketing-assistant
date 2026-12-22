import "server-only";
import { randomBytes } from "node:crypto";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { workspacePlan } from "./plan";
import { guessMapping, mapRows, mergeSynced, parseCsv, type MafixField, type ParsedSheet, type SyncResult } from "../contact-import";
import type { Contact } from "../types";

// Contacten → Bronnen: linked sources synchronised into the workspace contacts
// (business_profiles.data.contacts) with the same optimistic version check as
// a normal save. Tables: migration 20261209120000_contact_sources.sql.
// Nothing here scrapes websites: Mafix only reads a Google Sheet the customer
// shared with a link, and receives what the customer's own form posts.

const db = () => adminClient();
const log = (event: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ event, ...extra }));

export type SourceKind = "google_sheet" | "webform";
export type Frequency = "daily" | "weekly";
export type SourceRow = {
  id: string;
  workspace_id: string;
  kind: SourceKind;
  name: string;
  config: { sheetId?: string; gid?: string; mapping?: Record<string, MafixField | "">; newsletterFormId?: string };
  public_key: string | null;
  frequency: Frequency;
  active: boolean;
  next_sync_at: string;
  last_sync_at: string | null;
  last_status: "ok" | "error" | "running" | null;
  last_error: string | null;
  last_result: SyncResult | null;
  created_at: string;
};
export const SOURCE_COLUMNS = "id,workspace_id,kind,name,config,public_key,frequency,active,next_sync_at,last_sync_at,last_status,last_error,last_result,created_at";

export const nextSync = (f: Frequency, from = Date.now()) => new Date(from + (f === "daily" ? 1 : 7) * 86400000).toISOString();
export const newPublicKey = () => randomBytes(24).toString("base64url");

/** A missing table (migration not run yet) becomes a clear 503 instead of a crash. */
export function tableError(e: unknown): never {
  const code = (e as { code?: string })?.code;
  if (code === "42P01" || code === "PGRST205") throw new HttpError(503, "Bronnen zijn nog niet beschikbaar: de database-update voor contactbronnen is nog niet uitgevoerd.");
  throw e;
}

/** Reads the CSV export of a Google Sheet shared as "anyone with the link can view". */
export async function fetchSheet(sheetId: string, gid: string): Promise<ParsedSheet> {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv&gid=${encodeURIComponent(gid)}`;
  let res: Response;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { Accept: "text/csv" } });
  } catch {
    throw new HttpError(502, "Google Sheets reageerde niet. Probeer het later opnieuw.");
  }
  // Google answers from its own hosts only; a redirect elsewhere is refused.
  const host = res.url ? new URL(res.url).hostname : "docs.google.com";
  if (!/(^|\.)(google\.com|googleusercontent\.com)$/.test(host)) throw new HttpError(400, "Mafix kan deze sheet niet lezen. Controleer de link.");
  const type = res.headers.get("content-type") || "";
  // A private sheet answers with a Google sign-in page instead of CSV.
  if (!res.ok || !type.includes("text/csv"))
    throw new HttpError(400, "Mafix kan deze sheet niet lezen. Zet delen op 'Iedereen met de link kan bekijken' en controleer de link.");
  const size = Number(res.headers.get("content-length") || 0);
  if (size > 5_000_000) throw new HttpError(413, "Deze sheet is te groot (maximaal 5 MB).");
  // Without a declared size: stop reading at the limit instead of loading everything.
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (res.body)
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      total += chunk.length;
      if (total > 5_000_000) throw new HttpError(413, "Deze sheet is te groot (maximaal 5 MB).");
      chunks.push(chunk);
    }
  const text = Buffer.concat(chunks).toString("utf8");
  return parseCsv(text);
}

export async function previewSheet(sheetId: string, gid: string) {
  const sheet = await fetchSheet(sheetId, gid);
  if (!sheet.headers.length) throw new HttpError(400, "De sheet is leeg. Zet de kolomnamen in de eerste rij.");
  return { headers: sheet.headers, rows: sheet.rows.length, sample: sheet.rows.slice(0, 3), mapping: guessMapping(sheet.headers) };
}

async function rowsFor(source: SourceRow): Promise<{ rows: Partial<Record<MafixField, string>>[]; itemIds: string[]; touch: boolean }> {
  if (source.kind === "google_sheet") {
    const { sheetId, gid, mapping } = source.config;
    if (!sheetId || !mapping || !Object.values(mapping).includes("email")) throw new HttpError(400, "Deze bron mist een kolom voor het e-mailadres.");
    const sheet = await fetchSheet(sheetId, gid || "0");
    return { rows: mapRows(sheet, mapping), itemIds: [], touch: false };
  }
  const { data, error } = await db()
    .from("contact_source_items")
    .select("id,email,first_name,last_name,phone,company")
    .eq("source_id", source.id)
    .is("merged_at", null)
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) tableError(error);
  return {
    rows: (data || []).map((r) => ({ email: r.email, firstName: r.first_name || "", lastName: r.last_name || "", phone: r.phone || "", company: r.company || "" })),
    itemIds: (data || []).map((r) => r.id as string),
    touch: true,
  };
}

/**
 * One synchronisation of one source. Retries the workspace write on a version
 * conflict (someone saved meanwhile), then records time, status and counts.
 */
export async function syncSource(source: SourceRow): Promise<SyncResult> {
  const started = new Date();
  await db().from("contact_sources").update({ last_status: "running" }).eq("id", source.id);
  try {
    const { rows, itemIds, touch } = await rowsFor(source);
    const { plan } = await workspacePlan(source.workspace_id);
    let result: SyncResult = { added: 0, updated: 0, skipped: 0 };
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: ws, error } = await db().from("business_profiles").select("data,version").eq("workspace_id", source.workspace_id).single();
      if (error) throw error;
      const data = (ws.data || {}) as { contacts?: Contact[] };
      const merged = mergeSynced(data.contacts || [], rows, {
        sourceId: source.id,
        origin: source.name,
        now: started.toISOString(),
        limit: plan.contacts,
        newId: () => "contact-" + crypto.randomUUID(),
        touch,
      });
      result = merged.result;
      if (!result.added && !result.updated) break;
      const { data: saved, error: saveError } = await db()
        .from("business_profiles")
        .update({ data: { ...data, contacts: merged.contacts }, version: (ws.version as number) + 1, updated_at: new Date().toISOString() })
        .eq("workspace_id", source.workspace_id)
        .eq("version", ws.version)
        .select("version")
        .maybeSingle();
      if (saveError) throw saveError;
      if (saved) break;
      if (attempt === 2) throw new HttpError(409, "De werkruimte werd tegelijk gewijzigd. Probeer het zo opnieuw.");
    }
    if (itemIds.length) await db().from("contact_source_items").update({ merged_at: new Date().toISOString() }).in("id", itemIds);
    await db()
      .from("contact_sources")
      .update({ last_sync_at: started.toISOString(), last_status: "ok", last_error: null, last_result: result, next_sync_at: nextSync(source.frequency, started.getTime()) })
      .eq("id", source.id);
    log("contact_source_synced", { kind: source.kind, ...result });
    return result;
  } catch (e) {
    const message = e instanceof HttpError ? e.message : "Synchroniseren is niet gelukt. Mafix probeert het later opnieuw.";
    // A failed sync tries again in an hour, not a whole period later.
    await db()
      .from("contact_sources")
      .update({ last_sync_at: started.toISOString(), last_status: "error", last_error: message.slice(0, 300), next_sync_at: new Date(started.getTime() + 3600000).toISOString() })
      .eq("id", source.id);
    log("contact_source_failed", { kind: source.kind, code: e instanceof HttpError ? e.status : (e as { code?: string })?.code || "error" });
    throw e instanceof HttpError ? e : new HttpError(503, message);
  }
}

/** Cron: every due source, oldest first, at most `max` per run. */
export async function runDueSources(max = 20) {
  const { data, error } = await db()
    .from("contact_sources")
    .select(SOURCE_COLUMNS)
    .eq("active", true)
    .lte("next_sync_at", new Date().toISOString())
    .order("next_sync_at", { ascending: true })
    .limit(max);
  if (error) tableError(error);
  let ok = 0,
    failed = 0;
  for (const s of (data || []) as SourceRow[]) {
    try {
      await syncSource(s);
      ok++;
    } catch {
      failed++;
    }
  }
  return { contactSources: ok, contactSourcesFailed: failed };
}

/** What the browser sees of a source; the config only as far as needed. */
export function publicSource(s: SourceRow) {
  return {
    id: s.id,
    kind: s.kind,
    name: s.name,
    frequency: s.frequency,
    active: s.active,
    publicKey: s.kind === "webform" ? s.public_key : null,
    sheetId: s.config.sheetId || null,
    gid: s.config.gid || null,
    mapping: s.config.mapping || null,
    newsletterFormId: s.config.newsletterFormId || null,
    nextSyncAt: s.next_sync_at,
    lastSyncAt: s.last_sync_at,
    lastStatus: s.last_status,
    lastError: s.last_error,
    lastResult: s.last_result,
    createdAt: s.created_at,
  };
}
