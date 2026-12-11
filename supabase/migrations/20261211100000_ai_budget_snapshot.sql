-- One consistent snapshot after inserting the request reservation. Aggregation
-- stays inside PostgreSQL, so PostgREST's output row limit cannot hide spend.
create index if not exists ai_usage_budget_created_idx on public.ai_usage (created_at);

create or replace function public.ai_budget_snapshot(
  p_workspace uuid, p_user uuid, p_month timestamptz, p_day timestamptz,
  p_period timestamptz, p_recent timestamptz
) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'globalCost', coalesce((select sum(cost_micro_usd) from public.ai_usage
      where created_at >= p_month or (status = 'pending' and created_at >= p_recent)), 0),
    'workspaceTokens', coalesce((select sum(input_tokens::bigint + output_tokens) from public.ai_usage
      where workspace_id = p_workspace and created_at >= p_month), 0),
    'daily', (select count(*) from public.ai_usage
      where user_id = p_user and created_at >= p_day and model <> 'refused'),
    'running', (select count(*) from public.ai_usage
      where user_id = p_user and status = 'pending' and created_at >= p_recent),
    'features', coalesce((select jsonb_object_agg(f.feature, f.total) from (
      select feature, count(*) as total from public.ai_usage
      where workspace_id = p_workspace and created_at >= p_period
        and (status = 'succeeded' or (status = 'pending' and created_at >= p_recent))
      group by feature
    ) f), '{}'::jsonb)
  );
$$;
revoke all on function public.ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function public.ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz)
  to service_role;
