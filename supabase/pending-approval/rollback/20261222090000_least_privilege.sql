-- Terugdraaien van 20261222090000_least_privilege.sql: herstelt precies de
-- rechten en policies zoals productie ze had op 22 december 2026 (gelezen uit
-- de catalogus). Alleen gebruiken als er na de migratie iets niet werkt.
begin;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'workspaces', 'workspace_members', 'business_profiles', 'notifications', 'notification_preferences'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
  end loop;
  -- Broad default grants on the ten older tables.
  foreach t in array array['audit_logs', 'business_profiles', 'notification_preferences', 'notification_recipients', 'notifications', 'profiles', 'subscriptions', 'workspace_invoices', 'workspace_members', 'workspaces'] loop
    execute format('grant all on public.%I to anon, authenticated', t);
  end loop;
  -- Read access with RLS on the newer tables.
  foreach t in array array['agent_actions', 'agent_conversations', 'agent_folders', 'agent_messages', 'ai_usage', 'automation_permissions', 'automation_runs', 'content_memory', 'content_performance', 'email_campaign_runs', 'inbox_conversations', 'inbox_messages', 'instagram_publications', 'library_albums', 'library_files', 'newsletter_consent_events', 'newsletter_forms', 'newsletter_subscribers', 'research_reports', 'seo_scans', 'seo_sites', 'seo_task_states'] loop
    if to_regclass('public.' || t) is not null then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
end $$;
revoke update on public.notifications, public.profiles from authenticated;
revoke update on public.workspaces from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update (full_name, first_name, last_name, phone, photo, username) on public.profiles to authenticated;

drop policy if exists business_read on public.business_profiles;
create policy business_read on public.business_profiles for select to authenticated using (public.member_role(workspace_id) is not null);
drop policy if exists business_write on public.business_profiles;
create policy business_write on public.business_profiles for update to authenticated
  using (public.member_role(workspace_id) in ('OWNER', 'ADMIN'))
  with check (public.member_role(workspace_id) in ('OWNER', 'ADMIN'));
drop function if exists public.workspace_approved(uuid);
drop function if exists public.session_mfa_ok();
alter function public.member_role(uuid) set search_path = public;

alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
commit;
