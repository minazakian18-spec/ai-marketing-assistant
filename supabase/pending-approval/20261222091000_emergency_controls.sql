-- Noodschakelaars (emergency controls) and clean-up of technical records.
--
-- LET OP: NIET UITVOEREN ZONDER AKKOORD VAN DE EIGENAAR.
-- Stappen en controle: docs/security/PRODUCTION_ACTIONS.md (PA-02).
--
-- Adds one table and two functions. Changes no existing data. The table is
-- empty: nothing is switched off until a platform administrator does so in
-- Beheer (with two-step verification). Safe to run more than once.
begin;

create table if not exists public.emergency_controls (
  control text not null check (control ~ '^(ai|social|email|reviews|jobs|integration:[a-z_]{2,40})$'),
  -- '*' = everywhere, otherwise the id of one workspace.
  scope text not null default '*' check (scope = '*' or scope ~ '^[0-9a-f-]{36}$'),
  reason text not null default '' check (char_length(reason) <= 300),
  disabled_by uuid references auth.users on delete set null,
  disabled_at timestamptz not null default now(),
  primary key (control, scope)
);
alter table public.emergency_controls enable row level security;
revoke all on public.emergency_controls from anon, authenticated;
grant select, insert, update, delete on public.emergency_controls to service_role;
comment on table public.emergency_controls is 'Server-only: RLS on without policies on purpose. A row switches a part of Mafix off (Beheer > Noodschakelaars).';

-- Removes only expired technical records (no customer content): rate limit
-- counters, used-up OAuth attempts and processed webhook ids. Not scheduled;
-- see SECURITY_MAINTENANCE.md.
create or replace function public.purge_technical_records() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a bigint; b bigint; c bigint;
begin
  delete from public.rate_limits where started_at < now() - interval '1 day';
  get diagnostics a = row_count;
  delete from public.oauth_states where expires_at < now() - interval '1 day';
  get diagnostics b = row_count;
  delete from public.media_webhook_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count;
  return jsonb_build_object('rate_limits', a, 'oauth_states', b, 'media_webhook_events', c);
end $$;
revoke all on function public.purge_technical_records() from public, anon, authenticated;
grant execute on function public.purge_technical_records() to service_role;

commit;
