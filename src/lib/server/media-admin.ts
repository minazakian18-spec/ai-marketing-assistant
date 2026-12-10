import "server-only";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { mediaSettings } from "./media-credits";
import { PLANS, YEARLY_DISCOUNT_PERCENT, type PlanId } from "../plans";
import { billingState } from "../billing-state";
import type { MediaSettings } from "../media-pricing";

// Mavix administrators: what Video & Voice costs and earns, from registered
// data only (media_jobs, media_credit_*, subscriptions, ai_usage). Nothing is
// estimated beyond what the jobs recorded; amounts in USD are provider costs,
// revenue is the subscription list price per month (EUR).

type Job = { id: string; workspace_id: string; kind: string; provider: string; model: string; status: string; reserved_credits: number; charged_credits: number | null; actual_usd: number | string | null; estimate_usd: number | string; max_usd: number | string; error: string | null; created_at: string };
type Sub = { workspace_id: string; plan: string | null; status: string; billing_interval: string | null; current_period_end: string | null };
type Ws = { id: string; name: string; monthly_price_cents?: number | null };

const usd = (j: Job) => Number(j.actual_usd ?? 0);
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Monthly subscription revenue (EUR) for one workspace, from the subscription row. */
export function monthlyRevenue(ws: Ws, sub: Sub | undefined) {
  const state = billingState(sub || null);
  if (!sub || !["active", "trialing", "past_due"].includes(state)) return 0;
  if (ws.monthly_price_cents != null) return ws.monthly_price_cents / 100;
  const id = (["starter", "growth", "autopilot"] as const).find((p) => p === sub.plan) as PlanId | undefined;
  if (!id || state === "trialing") return 0;
  const price = PLANS[id].monthlyPrice;
  return sub.billing_interval === "year" ? round(price * (1 - YEARLY_DISCOUNT_PERCENT / 100)) : price;
}

/** Pure aggregation, so it can be tested without a database. */
export function overview(o: { jobs: Job[]; workspaces: Ws[]; subs: Sub[]; textCostMicroUsd: Map<string, number>; settings: MediaSettings; now?: Date }) {
  const now = o.now || new Date();
  const eur = (n: number) => round(n * o.settings.eurPerUsd);
  const done = o.jobs.filter((j) => j.status === "completed");
  const providers: Record<string, { usd: number; jobs: number }> = {};
  const models: Record<string, { provider: string; usd: number; jobs: number; credits: number; failed: number }> = {};
  for (const j of o.jobs) {
    if (j.provider === "local") continue;
    const p = (providers[j.provider] ||= { usd: 0, jobs: 0 });
    p.usd += usd(j);
    if (j.status === "completed") p.jobs++;
    const m = (models[j.model] ||= { provider: j.provider, usd: 0, jobs: 0, credits: 0, failed: 0 });
    m.usd += usd(j);
    m.credits += j.charged_credits || 0;
    if (j.status === "completed") m.jobs++;
    if (j.status === "failed") m.failed++;
  }
  // Last 30 days, per day (Amsterdam date).
  const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const days: { date: string; usd: number; credits: number; jobs: number }[] = [];
  for (let i = 29; i >= 0; i--) days.push({ date: day(new Date(now.getTime() - i * 86400_000).toISOString()), usd: 0, credits: 0, jobs: 0 });
  for (const j of o.jobs) {
    const d = days.find((x) => x.date === day(j.created_at));
    if (!d) continue;
    d.usd += usd(j);
    d.credits += j.charged_credits || 0;
    if (j.status === "completed") d.jobs++;
  }
  const open = o.jobs.filter((j) => (j.status === "queued" || j.status === "processing") && j.reserved_credits > 0);
  const failed = o.jobs.filter((j) => j.status === "failed").slice(0, 25);
  const subOf = new Map(o.subs.map((s) => [s.workspace_id, s]));
  const byWs = new Map<string, Job[]>();
  for (const j of o.jobs) byWs.set(j.workspace_id, [...(byWs.get(j.workspace_id) || []), j]);
  const customers = o.workspaces
    .map((w) => {
      const list = byWs.get(w.id) || [];
      const revenue = monthlyRevenue(w, subOf.get(w.id));
      const mediaUsd = list.reduce((n, j) => n + usd(j), 0);
      const textUsd = (o.textCostMicroUsd.get(w.id) || 0) / 1_000_000;
      const credits = list.reduce((n, j) => n + (j.charged_credits || 0), 0);
      const failedRecent = list.filter((j) => j.status === "failed" && now.getTime() - Date.parse(j.created_at) < 86400_000).length;
      const warnings: string[] = [];
      if (revenue > 0 && eur(mediaUsd + textUsd) > revenue * 0.5) warnings.push("API-kosten boven 50% van de omzet");
      if (revenue === 0 && mediaUsd > 5) warnings.push("Kosten zonder betaald abonnement");
      if (failedRecent >= 5) warnings.push(`${failedRecent} mislukte opdrachten in 24 uur`);
      return { id: w.id, name: w.name, revenueEur: revenue, mediaUsd: round(mediaUsd, 4), textUsd: round(textUsd, 4), costEur: eur(mediaUsd + textUsd), contributionEur: round(revenue - eur(mediaUsd + textUsd)), credits, jobs: list.filter((j) => j.status === "completed").length, warnings };
    })
    .filter((c) => c.jobs || c.mediaUsd || c.revenueEur)
    .sort((a, b) => b.costEur - a.costEur);
  const mediaUsd = o.jobs.reduce((n, j) => n + usd(j), 0);
  const textUsd = [...o.textCostMicroUsd.values()].reduce((n, v) => n + v, 0) / 1_000_000;
  const revenue = customers.reduce((n, c) => n + c.revenueEur, 0);
  return {
    totals: {
      revenueEur: round(revenue),
      mediaUsd: round(mediaUsd, 4),
      textUsd: round(textUsd, 4),
      costEur: eur(mediaUsd + textUsd),
      contributionEur: round(revenue - eur(mediaUsd + textUsd)),
      credits: done.reduce((n, j) => n + (j.charged_credits || 0), 0),
      jobs: done.length,
      failed: o.jobs.filter((j) => j.status === "failed").length,
      budgetUsedPct: o.settings.globalMonthlyBudgetUsd > 0 ? round((mediaUsd / o.settings.globalMonthlyBudgetUsd) * 100, 1) : null,
      usdPerCreditActual: done.length && done.reduce((n, j) => n + (j.charged_credits || 0), 0) ? round(done.reduce((n, j) => n + usd(j), 0) / done.reduce((n, j) => n + (j.charged_credits || 0), 0), 4) : null,
    },
    providers: Object.entries(providers).map(([provider, v]) => ({ provider, usd: round(v.usd, 4), jobs: v.jobs })),
    models: Object.entries(models).map(([model, v]) => ({ model, ...v, usd: round(v.usd, 4) })).sort((a, b) => b.usd - a.usd),
    days: days.map((d) => ({ ...d, usd: round(d.usd, 4) })),
    open: { count: open.length, credits: open.reduce((n, j) => n + j.reserved_credits, 0), maxUsd: round(open.reduce((n, j) => n + Number(j.max_usd), 0), 4), oldest: open.reduce<string | null>((m, j) => (!m || j.created_at < m ? j.created_at : m), null) },
    failed: failed.map((j) => ({ id: j.id, workspace: o.workspaces.find((w) => w.id === j.workspace_id)?.name || "—", model: j.model, error: j.error, at: j.created_at })),
    customers,
  };
}

const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();

export async function mediaAdminOverview() {
  const settings = await mediaSettings();
  if (!settings.ready) return { ready: false as const, settings };
  const db = adminClient();
  const since = new Date(Math.min(Date.parse(monthStart()), Date.now() - 30 * 86400_000)).toISOString();
  const [jobs, workspaces, subscriptions, usage, reservations] = await Promise.all([
    db.from("media_jobs").select("id,workspace_id,kind,provider,model,status,reserved_credits,charged_credits,actual_usd,estimate_usd,max_usd,error,created_at", { count: "exact" }).gte("created_at", since).order("created_at", { ascending: false }),
    db.from("workspaces").select("id,name,monthly_price_cents", { count: "exact" }).is("deleted_at", null),
    db.from("subscriptions").select("workspace_id,plan,status,billing_interval,current_period_end", { count: "exact" }),
    db.from("ai_usage").select("workspace_id,cost_micro_usd", { count: "exact" }).gte("created_at", monthStart()),
    db.from("media_jobs").select("reserved_credits,max_usd,created_at", { count: "exact" }).in("status", ["queued", "processing"]).gt("reserved_credits", 0).order("created_at").limit(1000),
  ]);
  if ([jobs, workspaces, subscriptions, usage, reservations].some((r) => r.error || (r.count ?? 0) > (r.data?.length ?? 0))) {
    throw new HttpError(503, "Het kostenoverzicht kon niet volledig worden geladen.");
  }
  const text = new Map<string, number>();
  for (const u of usage.data || []) text.set(u.workspace_id as string, (text.get(u.workspace_id as string) || 0) + Number(u.cost_micro_usd || 0));
  // Month figures for the totals and customers; the daily chart uses 30 days.
  const all = (jobs.data || []) as Job[];
  const month = all.filter((j) => j.created_at >= monthStart());
  const result = overview({ jobs: month, workspaces: (workspaces.data || []) as Ws[], subs: (subscriptions.data || []) as Sub[], textCostMicroUsd: text, settings });
  result.days = overview({ jobs: all, workspaces: [], subs: [], textCostMicroUsd: new Map(), settings }).days;
  const open = reservations.data || [];
  result.open = {
    count: open.length,
    credits: open.reduce((sum, j) => sum + Number(j.reserved_credits), 0),
    maxUsd: round(open.reduce((sum, j) => sum + Number(j.max_usd), 0), 4),
    oldest: open[0]?.created_at || null,
  };
  return { ready: true as const, settings, ...result };
}
