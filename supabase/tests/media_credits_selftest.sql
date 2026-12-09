-- Self-test for 20261211090000_media_credits.sql. Run ONLY on a staging or
-- local database (never production): it creates a temporary workspace inside
-- a transaction and rolls everything back at the end.
--   psql "$STAGING_DATABASE_URL" -f supabase/tests/media_credits_selftest.sql
begin;
do $$
declare
  ws uuid := gen_random_uuid();
  j1 uuid; j2 uuid; j3 uuid;
  bal integer;
  failed boolean;
begin
  insert into public.workspaces (id, name) values (ws, 'Selftest media credits');

  -- Grant: idempotent per period.
  perform public.media_grant(ws, '2026-12-01', 150);
  perform public.media_grant(ws, '2026-12-01', 150);
  select balance into bal from public.media_credit_accounts where workspace_id = ws;
  assert bal = 150, 'grant once per period';

  -- Reserve, then settle below the reservation: the rest comes back.
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'video', 'higgsfield', 'test', 'selftest-0001') returning id into j1;
  perform public.media_reserve(ws, j1, 20, 1.0, 200, 1000000, 3);
  perform public.media_reserve(ws, j1, 20, 1.0, 200, 1000000, 3); -- idempotent
  select balance into bal from public.media_credit_accounts where workspace_id = ws;
  assert bal = 130, 'reserve once per job';
  perform public.media_settle(j1, 'completed', 12, 0.48, 'estimate', null);
  perform public.media_settle(j1, 'completed', 12, 0.48, 'estimate', null); -- idempotent
  select balance into bal from public.media_credit_accounts where workspace_id = ws;
  assert bal = 138, 'refund of the unused 8 credits, once';

  -- A charge above the reservation is capped.
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'video', 'higgsfield', 'test', 'selftest-0002') returning id into j2;
  perform public.media_reserve(ws, j2, 10, 0.5, 200, 1000000, 3);
  perform public.media_settle(j2, 'completed', 99, 5, 'estimate', null);
  assert (select charged_credits from public.media_jobs where id = j2) = 10, 'never more than reserved';

  -- Failure: full refund.
  insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'voice', 'elevenlabs', 'test', 'selftest-0003') returning id into j3;
  perform public.media_reserve(ws, j3, 5, 0.2, 200, 1000000, 3);
  perform public.media_settle(j3, 'failed', 5, null, null, 'Provider error');
  select balance into bal from public.media_credit_accounts where workspace_id = ws;
  assert bal = 128, 'failed job costs nothing';

  -- Not enough credits: refused, balance unchanged, never negative.
  failed := false;
  begin
    insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'video', 'higgsfield', 'test', 'selftest-0004') returning id into j1;
    perform public.media_reserve(ws, j1, 500, 1, 0, 1000000, 3);
  exception when others then failed := sqlerrm like '%insufficient_credits%';
  end;
  assert failed, 'insufficient credits refused';

  -- Daily limit.
  failed := false;
  begin
    insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'video', 'higgsfield', 'test', 'selftest-0005') returning id into j1;
    perform public.media_reserve(ws, j1, 30, 1, 40, 1000000, 3);
  exception when others then failed := sqlerrm like '%daily_limit%';
  end;
  assert failed, 'daily limit refused';

  -- Global budget.
  failed := false;
  begin
    insert into public.media_jobs (workspace_id, kind, provider, model, idempotency_key) values (ws, 'video', 'higgsfield', 'test', 'selftest-0006') returning id into j1;
    perform public.media_reserve(ws, j1, 1, 999999, 0, 10, 3);
  exception when others then failed := sqlerrm like '%global_budget%';
  end;
  assert failed, 'global budget refused';

  -- Admin adjustment never below zero.
  failed := false;
  begin perform public.media_adjust(ws, -100000, 'test', null);
  exception when others then failed := sqlerrm like '%negative_balance%';
  end;
  assert failed, 'no negative balance';

  -- New period: unused credits expire, the new allowance is granted.
  perform public.media_grant(ws, '2027-01-01', 150);
  select balance into bal from public.media_credit_accounts where workspace_id = ws;
  assert bal = 150, 'new period';
  raise notice 'media credits selftest: all checks passed';
end $$;
rollback;
