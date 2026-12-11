-- Isolated local/staging database only. All fixtures roll back.
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  created timestamptz := now();
  month_start timestamptz := date_trunc('month', now());
  snapshot jsonb;
  held uuid;
  charged uuid;
  candidate uuid;
  refused boolean := false;
begin
  insert into public.workspaces (id, name) values (a, 'Engineering A'), (b, 'Engineering B');
  insert into public.business_profiles (workspace_id, data, version) values (a, '{}', 2), (b, '{}', 2);
  insert into public.newsletter_subscribers (workspace_id, email, email_normalized, status)
    values (a, 'test@example.invalid', 'test@example.invalid', 'subscribed'),
           (b, 'test@example.invalid', 'test@example.invalid', 'subscribed');

  assert public.save_workspace_with_unsubscribes(a, 1, '{}', '[{"email":"test@example.invalid","hash":"fixture"}]') is null;
  assert not exists (select 1 from public.email_suppressions where workspace_id = a);
  assert public.save_workspace_with_unsubscribes(a, 2, '{}', '[{"email":"test@example.invalid","hash":"fixture"}]') = 3;
  assert (select status from public.newsletter_subscribers where workspace_id = a) = 'unsubscribed';
  assert (select status from public.newsletter_subscribers where workspace_id = b) = 'subscribed';
  assert (select count(*) from public.newsletter_consent_events where workspace_id = a) = 1;
  assert not has_function_privilege('authenticated', 'public.save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb)', 'execute');

  snapshot := public.ai_budget_snapshot(a, null, month_start, created - interval '1 day', month_start, created - interval '15 minutes');
  insert into public.ai_usage (workspace_id, feature, model, status, input_tokens, cost_micro_usd, created_at)
    select a, 'inbox_reply', 'fixture', 'succeeded', 3, 5, created from generate_series(1, 1200);
  assert (public.ai_budget_snapshot(a, null, month_start, created - interval '1 day', month_start, created - interval '15 minutes')->>'globalCost')::bigint
    = (snapshot->>'globalCost')::bigint + 6000;
  assert (public.ai_budget_snapshot(a, null, month_start, created - interval '1 day', month_start, created - interval '15 minutes')->>'workspaceTokens')::bigint = 3600;
  assert (public.ai_budget_snapshot(b, null, month_start, created - interval '1 day', month_start, created - interval '15 minutes')->>'workspaceTokens')::bigint = 0;
  assert not has_function_privilege('authenticated', 'public.ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz)', 'execute');

  perform public.media_grant(a, to_char(month_start, 'YYYY-MM-DD'), 100);
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key, created_at)
    values (a, 'video', 'higgsfield', 'fixture', 'fixture-held', month_start - interval '1 day') returning id into held;
  perform public.media_reserve(a, held, 10, 4, 0, 1000000, 5);
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key)
    values (a, 'video', 'higgsfield', 'fixture', 'fixture-charged') returning id into charged;
  perform public.media_reserve(a, charged, 10, 1, 0, 1000000, 5);
  perform public.media_settle(charged, 'failed', 0, 5, 'provider', 'Provider charged after a failure');
  assert (select actual_usd from public.media_jobs where id = charged) = 5;
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key)
    values (a, 'video', 'higgsfield', 'fixture', 'fixture-candidate') returning id into candidate;
  begin
    perform public.media_reserve(a, candidate, 1, 1, 0, 9.5, 5);
  exception when others then refused := sqlerrm = 'global_budget';
  end;
  assert refused, 'prior-month exposure and recorded charges on failed jobs count toward the ceiling';
end $$;
rollback;
