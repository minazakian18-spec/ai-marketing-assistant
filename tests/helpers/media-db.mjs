import { memoryDb } from "./server-loader.mjs";

// In-memory stand-in for the media credit tables and the database functions
// of supabase/migrations/20261211090000_media_credits.sql (media_grant,
// media_reserve, media_settle, media_adjust). Each function runs without
// awaiting, so like a row lock in Postgres two calls never interleave. The
// SQL itself is checked on staging with supabase/tests/media_credits_selftest.sql.
export function mediaDb(tables = {}, { now = () => new Date() } = {}) {
  for (const t of ["media_settings", "media_credit_accounts", "media_jobs", "media_credit_ledger", "media_webhook_events", "library_files"]) tables[t] ||= [];
  const base = memoryDb(tables, { uuid: true });
  const unique = { media_jobs: ["workspace_id", "idempotency_key"], media_webhook_events: ["id"] };
  const defaults = {
    media_jobs: () => ({ status: "queued", input: {}, estimate: {}, estimate_usd: 0, max_usd: 0, reserved_credits: 0, charged_credits: null, actual_usd: null, actual_basis: null, provider_request_id: null, parent_id: null, file_id: null, error: null, polls: 0, next_poll_at: null, created_at: now().toISOString(), updated_at: now().toISOString(), finished_at: null }),
  };
  function from(table) {
    const q = base.from(table);
    const insert = q.insert;
    q.insert = (value) => {
      const keys = unique[table];
      if (keys && !Array.isArray(value) && tables[table].some((r) => keys.every((k) => r[k] === value[k]))) {
        const dup = { data: null, error: { code: "23505", message: "duplicate key" } };
        const chain = { select: () => chain, single: async () => dup, maybeSingle: async () => dup, then: (res, rej) => Promise.resolve(dup).then(res, rej) };
        return chain;
      }
      return insert(defaults[table] ? { ...defaults[table](), ...value } : value);
    };
    return q;
  }

  const account = (ws) => tables.media_credit_accounts.find((a) => a.workspace_id === ws);
  const job = (id) => tables.media_jobs.find((j) => j.id === id);
  const log = (row) => tables.media_credit_ledger.push({ id: tables.media_credit_ledger.length + 1, created_at: now().toISOString(), job_id: null, note: null, actor: null, ...row });
  const fail = (code) => {
    throw Object.assign(new Error(code), { pg: true });
  };
  const fns = {
    media_grant({ p_workspace, p_period, p_amount }) {
      if (p_amount < 0) fail("invalid_amount");
      let a = account(p_workspace);
      if (!a) tables.media_credit_accounts.push((a = { workspace_id: p_workspace, balance: 0, period: null, granted: 0 }));
      if (a.period === p_period) return a.balance;
      if (a.balance > 0) log({ workspace_id: p_workspace, kind: "expire", amount: -a.balance, balance_after: 0 });
      Object.assign(a, { balance: p_amount, period: p_period, granted: p_amount });
      log({ workspace_id: p_workspace, kind: "grant", amount: p_amount, balance_after: p_amount });
      return p_amount;
    },
    media_reserve({ p_workspace, p_job, p_credits, p_max_usd, p_daily_limit, p_global_budget_usd, p_max_active }) {
      if (p_credits <= 0) fail("invalid_amount");
      const j = job(p_job);
      if (!j || j.workspace_id !== p_workspace) fail("no_job");
      if (tables.media_credit_ledger.some((l) => l.job_id === p_job && l.kind === "reserve")) return account(p_workspace)?.balance;
      if (j.status !== "queued") fail("no_job");
      const t = now();
      const monthStart = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)).toISOString();
      const monthUsd = tables.media_jobs
        .filter((x) => x.id !== p_job)
        .reduce((n, x) => n + (["queued", "processing"].includes(x.status) && x.reserved_credits > 0
          ? Math.max(Number(x.actual_usd || 0), Number(x.max_usd))
          : x.created_at >= monthStart ? Number(x.actual_usd ?? (x.status === "completed" ? x.estimate_usd : 0)) : 0), 0);
      if (monthUsd + p_max_usd > p_global_budget_usd) fail("global_budget");
      const a = account(p_workspace);
      if (!a) fail("insufficient_credits");
      const active = tables.media_jobs.filter((x) => x.workspace_id === p_workspace && ["queued", "processing"].includes(x.status) && x.reserved_credits > 0 && x.id !== p_job).length;
      if (active >= p_max_active) fail("too_many_active");
      const dayStart = new Date(t.getTime() - 24 * 3600_000).toISOString();
      const today = -tables.media_credit_ledger.filter((l) => l.workspace_id === p_workspace && ["reserve", "refund"].includes(l.kind) && l.created_at >= dayStart).reduce((n, l) => n + l.amount, 0);
      if (p_daily_limit > 0 && today + p_credits > p_daily_limit) fail("daily_limit");
      if (a.balance < p_credits) fail("insufficient_credits");
      a.balance -= p_credits;
      Object.assign(j, { reserved_credits: p_credits, max_usd: p_max_usd });
      log({ workspace_id: p_workspace, job_id: p_job, kind: "reserve", amount: -p_credits, balance_after: a.balance });
      return a.balance;
    },
    media_settle({ p_job, p_status, p_charge, p_actual_usd, p_actual_basis, p_error }) {
      if (!["completed", "failed", "cancelled"].includes(p_status)) fail("invalid_status");
      const j = job(p_job);
      if (!j) fail("no_job");
      if (j.charged_credits !== null && j.charged_credits !== undefined) return 0;
      const charge = p_status === "completed" ? Math.max(0, Math.min(p_charge ?? 0, j.reserved_credits)) : 0;
      const refund = j.reserved_credits - charge;
      if (refund > 0) {
        const a = account(j.workspace_id);
        a.balance += refund;
        log({ workspace_id: j.workspace_id, job_id: p_job, kind: "refund", amount: refund, balance_after: a.balance });
      }
      Object.assign(j, { status: p_status, charged_credits: charge, actual_usd: p_status === "completed" ? p_actual_usd : p_actual_usd ?? 0, actual_basis: p_actual_basis, error: p_error ? String(p_error).slice(0, 300) : null, finished_at: now().toISOString(), next_poll_at: null });
      return refund;
    },
    media_adjust({ p_workspace, p_amount, p_note, p_actor }) {
      let a = account(p_workspace);
      if (!a) tables.media_credit_accounts.push((a = { workspace_id: p_workspace, balance: 0, period: null, granted: 0 }));
      if (a.balance + p_amount < 0) fail("negative_balance");
      a.balance += p_amount;
      log({ workspace_id: p_workspace, kind: "adjust", amount: p_amount, balance_after: a.balance, note: p_note, actor: p_actor });
      return a.balance;
    },
  };
  async function rpc(name, args) {
    if (!fns[name]) return { data: null, error: { code: "PGRST202", message: "function not found" } };
    try {
      return { data: fns[name](args), error: null };
    } catch (e) {
      if (!e.pg) throw e;
      return { data: null, error: { code: "P0001", message: e.message } };
    }
  }
  return { from, rpc, tables };
}

export const SETTINGS_ROW = {
  id: 1,
  enabled: true,
  plan_credits: { starter: 150, growth: 400, autopilot: 1000 },
  eur_per_credit: 0.05,
  safety_margin: 1.25,
  eur_per_usd: 0.93,
  daily_credit_limit: 0,
  global_monthly_budget_usd: 1000,
  unknown_usd_per_second: 0.4,
  max_active_jobs: 20,
};
