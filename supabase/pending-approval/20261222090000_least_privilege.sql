-- Least privilege for the browser roles (anon, authenticated).
--
-- LET OP: NIET UITVOEREN ZONDER AKKOORD VAN DE EIGENAAR.
-- Dit bestand staat bewust niet in supabase/migrations/. Stappen, controle en
-- terugdraaien: docs/security/PRODUCTION_ACTIONS.md (PA-01).
--
-- Why: the app reads and writes almost everything on the server with the
-- service role, after its own session, workspace and role checks. Production
-- still has the broad default grants (INSERT/DELETE/TRUNCATE...) for anon and
-- authenticated on ten tables, and the policy business_write that
-- 202610230002_business_profiles_server_writes.sql should have removed.
--   * RLS does not cover TRUNCATE.
--   * business_write lets an owner skip the checks of /api/workspace.
--   * workspaces exposes admin_note and monthly_price_cents (Mafix staff
--     fields) to the members of that workspace.
--
-- What stays: exactly the tables and columns the app reads with the user's own
-- session (src/lib/server/access.ts, /api/workspace(s), /api/profile,
-- /api/notifications, /api/privacy, /api/team). No data is changed.
-- Safe to run more than once. One transaction: it applies completely or not.

begin;

-- 1. No table, view or sequence rights by default.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2. What the app uses with the user's session (rows still limited by RLS).
grant select on public.profiles to authenticated;
grant update (full_name, first_name, last_name, phone, photo, username) on public.profiles to authenticated;
grant select on public.workspace_members, public.business_profiles, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.notification_preferences to authenticated;
-- Not admin_note, monthly_price_cents or ai_monthly_token_limit.
grant select (id, name, created_at, deleted_at, access_status, access_changed_at) on public.workspaces to authenticated;

-- 3. Workspace data is written by the server only.
drop policy if exists business_write on public.business_profiles;

-- 4. The content of a workspace is only readable while Mafix gives it access:
--    a pending or suspended workspace cannot be read around the app.
create or replace function public.workspace_approved(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspaces s where s.id = $1 and s.deleted_at is null and s.access_status = 'approved')
$$;
revoke all on function public.workspace_approved(uuid) from public, anon;
grant execute on function public.workspace_approved(uuid) to authenticated, service_role;
drop policy if exists business_read on public.business_profiles;
create policy business_read on public.business_profiles for select to authenticated
  using (public.member_role(workspace_id) is not null and public.workspace_approved(workspace_id));

-- 5. Two-step verification also counts for direct database access: a session
--    of somebody with a verified factor must have used it (aal2).
create or replace function public.session_mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified')
$$;
revoke all on function public.session_mfa_ok() from public, anon;
grant execute on function public.session_mfa_ok() to authenticated, service_role;
do $$
declare t text;
begin
  foreach t in array array['profiles', 'workspaces', 'workspace_members', 'business_profiles', 'notifications', 'notification_preferences'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select public.session_mfa_ok())) with check ((select public.session_mfa_ok()))', t);
  end loop;
end $$;

-- 6. member_role(): back to an empty search_path (production has "public").
alter function public.member_role(uuid) set search_path = '';

-- 7. New tables, sequences and functions start without browser rights.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

commit;
