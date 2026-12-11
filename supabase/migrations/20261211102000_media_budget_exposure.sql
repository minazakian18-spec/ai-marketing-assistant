-- Retain exposure for unresolved jobs across month boundaries and recorded charges after failure.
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
  if j.status <> 'queued' then raise exception 'no_job'; end if;
  -- Global budget: one check at a time across all workspaces.
  perform pg_advisory_xact_lock(hashtext('media_global_budget'));
  select coalesce(sum(case
    when status in ('queued', 'processing') and reserved_credits > 0 then greatest(coalesce(actual_usd, 0), max_usd)
    when created_at >= date_trunc('month', now()) then coalesce(actual_usd, case when status = 'completed' then estimate_usd else 0 end)
    else 0 end), 0)
    into month_usd from public.media_jobs
    where id <> p_job and (created_at >= date_trunc('month', now()) or (status in ('queued', 'processing') and reserved_credits > 0));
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


