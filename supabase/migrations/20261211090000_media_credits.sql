-- Media credits for Video Studio (Higgsfield) and Voice Studio (ElevenLabs).
-- NOT applied automatically. Apply on staging first and run
-- supabase/tests/media_credits_selftest.sql there.
--
-- One balance per workspace, granted per plan period (unused credits expire
-- at the next grant). Every paid request reserves credits before the
-- provider is called and settles afterwards: what is not used goes back.
-- All balance changes happen inside the functions below, under a row lock
-- (select ... for update), so two requests can never spend the same credits
-- and a balance can never go below zero (check constraint as a last guard).
-- The global monthly budget is checked under an advisory lock.
-- The existing OpenAI text credits (ai_usage, lib/server/ai-usage.ts) are a
-- separate pool and are not touched.

create table if not exists public.media_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  plan_credits jsonb not null default '{"starter":150,"growth":400,"autopilot":1000}'::jsonb,
  eur_per_credit numeric(8,4) not null default 0.05 check (eur_per_credit > 0),
  safety_margin numeric(5,3) not null default 1.25 check (safety_margin >= 1 and safety_margin <= 3),
  eur_per_usd numeric(8,4) not null default 0.93 check (eur_per_usd > 0),
  daily_credit_limit integer not null default 200 check (daily_credit_limit >= 0),
  global_monthly_budget_usd numeric(12,2) not null default 50 check (global_monthly_budget_usd >= 0),
  unknown_usd_per_second numeric(8,4) not null default 0.40 check (unknown_usd_per_second > 0),
  max_active_jobs integer not null default 3 check (max_active_jobs between 1 and 20),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.media_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.media_credit_accounts (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  -- The plan period of the last grant (start date, yyyy-mm-dd).
  period text check (period is null or period ~ '^\d{4}-\d{2}-\d{2}$'),
  granted integer not null default 0 check (granted >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.media_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('video', 'voice', 'merge')),
  provider text not null check (provider in ('higgsfield', 'elevenlabs', 'local')),
  model text not null check (char_length(model) between 1 and 120),
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  title text check (title is null or char_length(title) <= 200),
  -- Validated settings only (no secrets, no provider URLs).
  input jsonb not null default '{}'::jsonb,
  estimate jsonb not null default '{}'::jsonb,
  estimate_usd numeric(10,4) not null default 0 check (estimate_usd >= 0),
  max_usd numeric(10,4) not null default 0 check (max_usd >= 0),
  reserved_credits integer not null default 0 check (reserved_credits >= 0),
  charged_credits integer check (charged_credits is null or charged_credits >= 0),
  actual_usd numeric(10,4) check (actual_usd is null or actual_usd >= 0),
  -- 'provider' = reported by the provider, 'estimate' = our best estimate.
  actual_basis text check (actual_basis is null or actual_basis in ('provider', 'estimate')),
  provider_request_id text check (provider_request_id is null or char_length(provider_request_id) <= 200),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 120),
  parent_id uuid references public.media_jobs(id) on delete set null,
  file_id uuid,
  error text check (error is null or char_length(error) <= 300),
  polls integer not null default 0,
  next_poll_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (workspace_id, idempotency_key)
);
create index if not exists media_jobs_workspace on public.media_jobs (workspace_id, created_at desc);
create index if not exists media_jobs_open on public.media_jobs (next_poll_at) where status in ('queued', 'processing');
create index if not exists media_jobs_provider on public.media_jobs (provider, provider_request_id);
create index if not exists media_jobs_month on public.media_jobs (created_at);

create table if not exists public.media_credit_ledger (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  job_id uuid references public.media_jobs(id) on delete set null,
  kind text not null check (kind in ('grant', 'expire', 'reserve', 'refund', 'adjust')),
  amount integer not null,
  balance_after integer not null check (balance_after >= 0),
  note text check (note is null or char_length(note) <= 200),
  actor uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists media_ledger_workspace on public.media_credit_ledger (workspace_id, created_at desc);
create unique index if not exists media_ledger_one_reserve on public.media_credit_ledger (job_id) where kind = 'reserve';

-- Provider webhooks are processed once (Standard Webhooks "webhook-id").
create table if not exists public.media_webhook_events (
  id text primary key check (char_length(id) <= 200),
  provider text not null,
  received_at timestamptz not null default now()
);

-- Monthly grant: idempotent per period.
create or replace function public.media_grant(p_workspace uuid, p_period text, p_amount integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.media_credit_accounts%rowtype;
begin
  if p_amount < 0 then raise exception 'invalid_amount'; end if;
  insert into public.media_credit_accounts (workspace_id) values (p_workspace) on conflict do nothing;
  select * into a from public.media_credit_accounts where workspace_id = p_workspace for update;
  if a.period is not distinct from p_period then return a.balance; end if;
  if a.balance > 0 then
    insert into public.media_credit_ledger (workspace_id, kind, amount, balance_after, note)
      values (p_workspace, 'expire', -a.balance, 0, 'Einde van de periode');
  end if;
  update public.media_credit_accounts set balance = p_amount, period = p_period, granted = p_amount, updated_at = now()
    where workspace_id = p_workspace;
  insert into public.media_credit_ledger (workspace_id, kind, amount, balance_after, note)
    values (p_workspace, 'grant', p_amount, p_amount, 'Maandtegoed vanaf ' || p_period);
  return p_amount;
end;
$$;

-- Reserve before the provider is called. Raises insufficient_credits,
-- daily_limit, too_many_active or global_budget; idempotent per job.
create or replace function public.media_reserve(
  p_workspace uuid, p_job uuid, p_credits integer, p_max_usd numeric,
  p_daily_limit integer, p_global_budget_usd numeric, p_max_active integer
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  a public.media_credit_accounts%rowtype;
  j public.media_jobs%rowtype;
  today_used integer;
  month_usd numeric;
  active integer;
begin
  if p_credits <= 0 then raise exception 'invalid_amount'; end if;
  select * into j from public.media_jobs where id = p_job and workspace_id = p_workspace for update;
  if not found then raise exception 'no_job'; end if;
  if exists (select 1 from public.media_credit_ledger where job_id = p_job and kind = 'reserve') then
    return (select balance from public.media_credit_accounts where workspace_id = p_workspace);
  end if;
  -- Global budget: one check at a time across all workspaces.
  perform pg_advisory_xact_lock(hashtext('media_global_budget'));
  select coalesce(sum(case when status = 'completed' then coalesce(actual_usd, estimate_usd)
                           when status in ('queued', 'processing') and reserved_credits > 0 then max_usd
                           else 0 end), 0)
    into month_usd from public.media_jobs
    where created_at >= date_trunc('month', now()) and id <> p_job;
  if month_usd + p_max_usd > p_global_budget_usd then raise exception 'global_budget'; end if;

  select * into a from public.media_credit_accounts where workspace_id = p_workspace for update;
  if not found then raise exception 'insufficient_credits'; end if;
  select count(*) into active from public.media_jobs
    where workspace_id = p_workspace and status in ('queued', 'processing') and reserved_credits > 0 and id <> p_job;
  if active >= p_max_active then raise exception 'too_many_active'; end if;
  -- Net credits used today (Amsterdam time): reservations minus refunds.
  select coalesce(-sum(amount), 0) into today_used from public.media_credit_ledger
    where workspace_id = p_workspace and kind in ('reserve', 'refund')
      and created_at >= (date_trunc('day', now() at time zone 'Europe/Amsterdam') at time zone 'Europe/Amsterdam');
  if p_daily_limit > 0 and today_used + p_credits > p_daily_limit then raise exception 'daily_limit'; end if;
  if a.balance < p_credits then raise exception 'insufficient_credits'; end if;

  update public.media_credit_accounts set balance = balance - p_credits, updated_at = now() where workspace_id = p_workspace;
  update public.media_jobs set reserved_credits = p_credits, max_usd = p_max_usd, updated_at = now() where id = p_job;
  insert into public.media_credit_ledger (workspace_id, job_id, kind, amount, balance_after, note)
    values (p_workspace, p_job, 'reserve', -p_credits, a.balance - p_credits, 'Gereserveerd');
  return a.balance - p_credits;
end;
$$;

-- Settle once: charge at most what was reserved, refund the rest.
-- p_status: completed (charge) or failed / cancelled (charge 0 = full refund).
create or replace function public.media_settle(
  p_job uuid, p_status text, p_charge integer, p_actual_usd numeric, p_actual_basis text, p_error text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  j public.media_jobs%rowtype;
  a public.media_credit_accounts%rowtype;
  charge integer;
  refund integer;
begin
  if p_status not in ('completed', 'failed', 'cancelled') then raise exception 'invalid_status'; end if;
  select * into j from public.media_jobs where id = p_job for update;
  if not found then raise exception 'no_job'; end if;
  if j.charged_credits is not null then return 0; end if;
  charge := case when p_status = 'completed' then greatest(0, least(coalesce(p_charge, 0), j.reserved_credits)) else 0 end;
  refund := j.reserved_credits - charge;
  if refund > 0 then
    select * into a from public.media_credit_accounts where workspace_id = j.workspace_id for update;
    update public.media_credit_accounts set balance = balance + refund, updated_at = now() where workspace_id = j.workspace_id;
    insert into public.media_credit_ledger (workspace_id, job_id, kind, amount, balance_after, note)
      values (j.workspace_id, p_job, 'refund', refund, a.balance + refund,
              case when p_status = 'completed' then 'Niet gebruikt deel terug' else 'Terug: ' || p_status end);
  end if;
  update public.media_jobs set
    status = p_status, charged_credits = charge,
    actual_usd = case when p_status = 'completed' then p_actual_usd else coalesce(p_actual_usd, 0) end,
    actual_basis = p_actual_basis, error = left(p_error, 300),
    finished_at = now(), updated_at = now(), next_poll_at = null
  where id = p_job;
  return refund;
end;
$$;

-- Admin correction (positive or negative); never below zero.
create or replace function public.media_adjust(p_workspace uuid, p_amount integer, p_note text, p_actor uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.media_credit_accounts%rowtype;
begin
  insert into public.media_credit_accounts (workspace_id) values (p_workspace) on conflict do nothing;
  select * into a from public.media_credit_accounts where workspace_id = p_workspace for update;
  if a.balance + p_amount < 0 then raise exception 'negative_balance'; end if;
  update public.media_credit_accounts set balance = balance + p_amount, updated_at = now() where workspace_id = p_workspace;
  insert into public.media_credit_ledger (workspace_id, kind, amount, balance_after, note, actor)
    values (p_workspace, 'adjust', p_amount, a.balance + p_amount, left(p_note, 200), p_actor);
  return a.balance + p_amount;
end;
$$;

revoke all on function public.media_grant(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.media_reserve(uuid, uuid, integer, numeric, integer, numeric, integer) from public, anon, authenticated;
revoke all on function public.media_settle(uuid, text, integer, numeric, text, text) from public, anon, authenticated;
revoke all on function public.media_adjust(uuid, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.media_grant(uuid, text, integer) to service_role;
grant execute on function public.media_reserve(uuid, uuid, integer, numeric, integer, numeric, integer) to service_role;
grant execute on function public.media_settle(uuid, text, integer, numeric, text, text) to service_role;
grant execute on function public.media_adjust(uuid, integer, text, uuid) to service_role;

-- Only the server (service role) reads and writes these tables; members see
-- their own data through Mavix' API after the workspace check.
alter table public.media_settings enable row level security;
alter table public.media_credit_accounts enable row level security;
alter table public.media_jobs enable row level security;
alter table public.media_credit_ledger enable row level security;
alter table public.media_webhook_events enable row level security;
revoke all on public.media_settings, public.media_credit_accounts, public.media_jobs, public.media_credit_ledger, public.media_webhook_events from anon, authenticated;

-- Voice-overs in the Bibliotheek: audio files in the existing private bucket.
update storage.buckets
  set allowed_mime_types = array_append(allowed_mime_types, 'audio/mpeg')
  where id = 'library' and not ('audio/mpeg' = any (allowed_mime_types));
alter table public.library_files drop constraint if exists library_files_kind_check;
alter table public.library_files add constraint library_files_kind_check
  check (kind in ('image', 'video', 'audio', 'logo', 'ai', 'document', 'other'));
