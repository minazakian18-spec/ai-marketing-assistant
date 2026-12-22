import "server-only";
import { assertEnabled } from "./emergency";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { workspacePlan } from "./plan";
import { DEFAULT_MEDIA_SETTINGS, creditLevel, settingsError, type MediaSettings } from "../media-pricing";

// Media credits (Video and Voice Studio): settings, the monthly grant and the
// reserve / settle cycle. Every balance change runs inside a database
// function under a row lock (migration 20261211090000_media_credits.sql);
// this module only calls them and turns their errors into plain Dutch.
// The OpenAI text credits (ai-usage.ts) are a separate pool on purpose: the
// existing plans and their credit counts stay exactly as they are.

const db = () => adminClient();
const missing = (e: { code?: string } | null) => !!e && ["42P01", "PGRST205", "42703", "PGRST202", "42883"].includes(e.code || "");

type Row = {
  enabled: boolean;
  plan_credits: { starter?: number; growth?: number; autopilot?: number };
  eur_per_credit: number | string;
  safety_margin: number | string;
  eur_per_usd: number | string;
  daily_credit_limit: number;
  global_monthly_budget_usd: number | string;
  unknown_usd_per_second: number | string;
  max_active_jobs: number;
};

const toSettings = (r: Row): MediaSettings => ({
  enabled: !!r.enabled,
  planCredits: {
    starter: Number(r.plan_credits?.starter ?? DEFAULT_MEDIA_SETTINGS.planCredits.starter),
    growth: Number(r.plan_credits?.growth ?? DEFAULT_MEDIA_SETTINGS.planCredits.growth),
    autopilot: Number(r.plan_credits?.autopilot ?? DEFAULT_MEDIA_SETTINGS.planCredits.autopilot),
  },
  eurPerCredit: Number(r.eur_per_credit),
  safetyMargin: Number(r.safety_margin),
  eurPerUsd: Number(r.eur_per_usd),
  dailyCreditLimit: Number(r.daily_credit_limit),
  globalMonthlyBudgetUsd: Number(r.global_monthly_budget_usd),
  unknownUsdPerSecond: Number(r.unknown_usd_per_second),
  maxActiveJobs: Number(r.max_active_jobs),
});

/** ready: false while the migration is not applied (then nothing paid can run). */
export async function mediaSettings(): Promise<MediaSettings & { ready: boolean }> {
  const { data, error } = await db().from("media_settings").select("*").eq("id", 1).maybeSingle();
  if (missing(error) || (!error && !data)) return { ...DEFAULT_MEDIA_SETTINGS, enabled: false, ready: false };
  if (error) throw new HttpError(503, "De instellingen voor media-credits konden niet worden geladen.");
  return { ...toSettings(data as Row), ready: true };
}

export async function saveMediaSettings(s: MediaSettings, actor: string) {
  const err = settingsError(s);
  if (err) throw new HttpError(400, err);
  const { error } = await db()
    .from("media_settings")
    .update({
      enabled: s.enabled,
      plan_credits: s.planCredits,
      eur_per_credit: s.eurPerCredit,
      safety_margin: s.safetyMargin,
      eur_per_usd: s.eurPerUsd,
      daily_credit_limit: s.dailyCreditLimit,
      global_monthly_budget_usd: s.globalMonthlyBudgetUsd,
      unknown_usd_per_second: s.unknownUsdPerSecond,
      max_active_jobs: s.maxActiveJobs,
      updated_by: actor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw new HttpError(503, missing(error) ? "Voer eerst de database-update voor media-credits uit." : "Opslaan is niet gelukt.");
}

/**
 * Monthly allowance for the workspace's plan. Beta workspaces get the
 * Starter allowance (paid media is costly; beta access stays generous for
 * text AI); a workspace without an active subscription gets none.
 */
export async function allowanceOf(workspaceId: string, s: MediaSettings) {
  const p = await workspacePlan(workspaceId);
  const credits = p.state === "inactive" ? 0 : p.planId ? s.planCredits[p.planId] : s.planCredits.starter;
  return { credits, planId: p.planId, state: p.state, period: p.period };
}

/** Grants this period's credits once (idempotent in the database). */
export async function ensureGrant(workspaceId: string, s: MediaSettings) {
  const a = await allowanceOf(workspaceId, s);
  const period = a.period.start.toISOString().slice(0, 10);
  const { data, error } = await db().rpc("media_grant", { p_workspace: workspaceId, p_period: period, p_amount: a.credits });
  if (error) throw new HttpError(503, missing(error) ? "Voer eerst de database-update voor media-credits uit." : "Je credits konden niet worden geladen.");
  return { balance: Number(data), granted: a.credits, period: a.period, planId: a.planId, state: a.state };
}

export async function creditStatus(workspaceId: string) {
  const s = await mediaSettings();
  if (!s.ready) return { ready: false, enabled: false, balance: 0, granted: 0, used: 0, level: "empty" as const, resetsOn: null, todayUsed: 0, dailyLimit: s.dailyCreditLimit };
  const g = await ensureGrant(workspaceId, s);
  const { data: acc } = await db().from("media_credit_accounts").select("balance,granted").eq("workspace_id", workspaceId).maybeSingle();
  const balance = Number((acc as { balance?: number } | null)?.balance ?? g.balance);
  const granted = Number((acc as { granted?: number } | null)?.granted ?? g.granted);
  const { data: today } = await db().from("media_credit_ledger").select("amount,kind,created_at").eq("workspace_id", workspaceId).in("kind", ["reserve", "refund"]).gte("created_at", new Date(Date.now() - 36 * 3600_000).toISOString());
  const todayUsed = -((today || []) as { amount: number; created_at: string }[]).filter((r) => Date.parse(r.created_at) >= startOfAmsterdamDay()).reduce((n, r) => n + r.amount, 0);
  return {
    ready: true,
    enabled: s.enabled,
    balance,
    granted,
    used: Math.max(0, granted - balance),
    level: creditLevel(balance, granted),
    resetsOn: g.period.end.toISOString(),
    todayUsed: Math.max(0, todayUsed),
    dailyLimit: s.dailyCreditLimit,
  };
}

/** Midnight in Amsterdam as a UTC timestamp. */
export function startOfAmsterdamDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const minutesSinceMidnight = (get("hour") % 24) * 60 + get("minute");
  return Math.floor(now.getTime() / 60000) * 60000 - minutesSinceMidnight * 60000;
}

const RESERVE_ERRORS: [RegExp, number, string][] = [
  [/insufficient_credits/, 402, "Je media-credits zijn op voor deze periode. Ze worden aangevuld aan het begin van je volgende periode."],
  [/daily_limit/, 429, "Je hebt de daglimiet voor media-credits bereikt. Morgen kun je weer verder."],
  [/too_many_active/, 429, "Er lopen al een paar opdrachten tegelijk. Wacht tot er een klaar is."],
  [/global_budget/, 503, "Video en voice zijn tijdelijk gepauzeerd: het maandbudget van Mafix is bereikt. Je credits blijven bewaard."],
];

/** Reserves before the provider is called; throws a clear HttpError when it cannot. */
export async function reserveCredits(o: { workspaceId: string; jobId: string; credits: number; maxUsd: number }, s: MediaSettings) {
  await assertEnabled("ai", o.workspaceId);
  const { data, error } = await db().rpc("media_reserve", {
    p_workspace: o.workspaceId,
    p_job: o.jobId,
    p_credits: o.credits,
    p_max_usd: o.maxUsd,
    p_daily_limit: s.dailyCreditLimit,
    p_global_budget_usd: s.globalMonthlyBudgetUsd,
    p_max_active: s.maxActiveJobs,
  });
  if (error) {
    const hit = RESERVE_ERRORS.find(([re]) => re.test(error.message || ""));
    if (hit) throw new HttpError(hit[1], hit[2]);
    throw new HttpError(503, missing(error) ? "Voer eerst de database-update voor media-credits uit." : "Credits reserveren is niet gelukt. Er is niets afgeschreven.");
  }
  return Number(data);
}

/** Settles once (charge at most what was reserved; the rest goes back). */
export async function settleCredits(o: { jobId: string; status: "completed" | "failed" | "cancelled"; charge: number; actualUsd: number | null; basis: "provider" | "estimate" | null; error?: string | null }) {
  const { data, error } = await db().rpc("media_settle", {
    p_job: o.jobId,
    p_status: o.status,
    p_charge: o.charge,
    p_actual_usd: o.actualUsd,
    p_actual_basis: o.basis,
    p_error: o.error ?? null,
  });
  if (error) {
    console.error(JSON.stringify({ event: "media_settle_failed", job: o.jobId, code: error.code }));
    throw new HttpError(503, "De afrekening van deze opdracht is niet gelukt; Mafix probeert het opnieuw.");
  }
  return Number(data);
}

export async function adjustCredits(o: { workspaceId: string; amount: number; note: string; actor: string }) {
  if (!Number.isInteger(o.amount) || o.amount === 0 || Math.abs(o.amount) > 100000) throw new HttpError(400, "Geef een heel aantal credits op.");
  const { data, error } = await db().rpc("media_adjust", { p_workspace: o.workspaceId, p_amount: o.amount, p_note: o.note.slice(0, 200), p_actor: o.actor });
  if (error) throw new HttpError(/negative_balance/.test(error.message || "") ? 400 : 503, /negative_balance/.test(error.message || "") ? "Het saldo kan niet onder nul komen." : "Aanpassen is niet gelukt.");
  return Number(data);
}
