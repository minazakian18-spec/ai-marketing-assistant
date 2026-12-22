-- Toegang tot Mafix geeft alleen de beheerder (public.platform_admins).
-- Niets wordt verwijderd: er komen kolommen, controles en functies bij. Wie nu
-- toegang heeft, houdt die zonder einddatum.
--
-- VOLGORDE: eerst dit bestand uitvoeren, daarna de app live zetten. De app die
-- nu live staat blijft werken voor klanten met toegang; alleen de knoppen in
-- Beheer werken pas weer met de nieuwe app. Veilig om opnieuw uit te voeren.
--
-- TERUGDRAAIEN (gegevens blijven staan):
--   drop trigger guard_workspace_access on public.workspaces;
--   drop trigger guard_member_access on public.workspace_members;
--   drop trigger guard_platform_admins on public.platform_admins;
--   en member_role() terugzetten naar 202609250001_saas.sql.

-- 1. Einddatum, begin van de huidige toegang en de status "geweigerd".
--    access_from: alles wat eerder gepland stond wordt nooit alsnog verstuurd.
alter table public.workspaces add column if not exists access_until timestamptz;
alter table public.workspaces add column if not exists access_from timestamptz;
alter table public.workspaces drop constraint if exists workspaces_access_status_check;
alter table public.workspaces add constraint workspaces_access_status_check
  check (access_status in ('pending','approved','suspended','rejected'));

-- 2. Ook een uitgenodigde collega heeft goedkeuring nodig. Leden die er nu al
--    zijn houden hun toegang (alleen bij de eerste keer uitvoeren).
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='workspace_members' and column_name='access_status') then
    alter table public.workspace_members add column access_status text not null default 'pending'
      check (access_status in ('pending','approved','suspended','rejected'));
    update public.workspace_members set access_status='approved';
  end if;
end $$;

-- 3. Wie is beheerder: in platform_admins EN een echt bevestigd e-mailadres.
create or replace function public.is_platform_admin(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.platform_admins a join auth.users u on u.id=a.user_id
    where a.user_id=p_user and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<now()))
$$;
revoke all on function public.is_platform_admin(uuid) from public,anon,authenticated;
grant execute on function public.is_platform_admin(uuid) to service_role;

-- De eigen werkruimte van de beheerder is altijd open.
create or replace function public.is_admin_workspace(p_workspace uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.workspace_members m
    where m.workspace_id=p_workspace and m.role='OWNER' and public.is_platform_admin(m.user_id))
$$;
revoke all on function public.is_admin_workspace(uuid) from public,anon,authenticated;
grant execute on function public.is_admin_workspace(uuid) to service_role;

-- 4. Alle leesregels (RLS) gebruiken member_role(). Zonder goedgekeurde, niet
--    verlopen toegang geeft die niets terug, dus is er ook buiten de app om
--    niets te lezen of te wijzigen.
create or replace function public.member_role(w uuid) returns public.workspace_role
language sql stable security definer set search_path='' as $$
  select m.role from public.workspace_members m join public.workspaces s on s.id=m.workspace_id
  where m.workspace_id=$1 and m.user_id=auth.uid() and s.deleted_at is null
    and ((m.access_status='approved' and s.access_status='approved' and (s.access_until is null or s.access_until>now()))
      or public.is_admin_workspace(m.workspace_id) and m.role='OWNER')
$$;
revoke all on function public.member_role(uuid) from public,anon;
grant execute on function public.member_role(uuid) to authenticated,service_role;

-- 5. Slot op de toegang: ook de server van Mafix kan die niet zelf wijzigen,
--    alleen de functies bij 6. (De SQL-editor van Supabase wel, als noodingang.)
create or replace function public.access_change_allowed() returns boolean
language sql stable set search_path='' as $$
  select session_user in ('postgres','supabase_admin') or coalesce(current_setting('mafix.access_change',true),'')='on'
$$;

create or replace function public.guard_workspace_access() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if public.access_change_allowed() then return new; end if;
  if tg_op='INSERT' then
    new.access_status:='pending'; new.access_until:=null; new.access_from:=null; new.access_changed_at:=null;
    return new;
  end if;
  if (new.access_status,new.access_until,new.access_from,new.access_changed_at)
     is distinct from (old.access_status,old.access_until,old.access_from,old.access_changed_at) then
    raise exception 'access_admin_only' using errcode='42501';
  end if;
  if new.deleted_at is not null and old.deleted_at is null and public.is_admin_workspace(new.id) then
    raise exception 'admin_workspace' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_workspace_access on public.workspaces;
create trigger guard_workspace_access before insert or update on public.workspaces
  for each row execute function public.guard_workspace_access();

create or replace function public.guard_member_access() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if public.access_change_allowed() then return new; end if;
  if tg_op='INSERT' then
    -- Alleen de allereerste eigenaar van een nieuwe werkruimte; die werkruimte wacht zelf nog.
    new.access_status:=case when new.role='OWNER' and not exists(
      select 1 from public.workspace_members m where m.workspace_id=new.workspace_id) then 'approved' else 'pending' end;
    return new;
  end if;
  if (new.access_status,new.role,new.user_id,new.workspace_id)
     is distinct from (old.access_status,old.role,old.user_id,old.workspace_id) then
    raise exception 'access_admin_only' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_member_access on public.workspace_members;
create trigger guard_member_access before insert or update on public.workspace_members
  for each row execute function public.guard_member_access();

-- Een extra beheerder kan alleen via de SQL-editor worden toegevoegd.
create or replace function public.guard_platform_admins() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if session_user in ('postgres','supabase_admin') then return new; end if;
  raise exception 'access_admin_only' using errcode='42501';
end $$;
drop trigger if exists guard_platform_admins on public.platform_admins;
create trigger guard_platform_admins before insert or update on public.platform_admins
  for each row execute function public.guard_platform_admins();
revoke all on function public.guard_workspace_access(),public.guard_member_access(),public.guard_platform_admins(),public.access_change_allowed()
  from public,anon,authenticated;

-- 6. De enige weg om toegang te geven, te weigeren of in te trekken. De database
--    kijkt zelf naar de ingelogde persoon (auth.uid()), niet naar wat de app zegt.
create or replace function public.set_workspace_access(p_workspace uuid,p_status text,p_until timestamptz default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.workspaces; was_open boolean; resumed boolean;
begin
  if auth.uid() is null or not public.is_platform_admin(auth.uid()) then raise exception 'access_admin_only' using errcode='42501'; end if;
  if p_status is null or p_status not in ('approved','rejected','suspended') then raise exception 'invalid_status' using errcode='22023'; end if;
  select * into s from public.workspaces where id=p_workspace and deleted_at is null for update;
  if s.id is null then raise exception 'not_found' using errcode='P0002'; end if;
  if public.is_admin_workspace(s.id) and (p_status<>'approved' or p_until is not null) then raise exception 'admin_workspace' using errcode='P0001'; end if;
  if p_status='approved' and p_until is not null and p_until<=now() then raise exception 'invalid_until' using errcode='22023'; end if;
  was_open:=s.access_status='approved' and (s.access_until is null or s.access_until>now());
  resumed:=p_status='approved' and not was_open;
  perform set_config('mafix.access_change','on',true);
  update public.workspaces set access_status=p_status, access_changed_at=now(),
    access_until=case when p_status='approved' then p_until end,
    access_from=case when resumed then now() else access_from end
  where id=s.id;
  perform set_config('mafix.access_change','off',true);
  insert into public.audit_logs(workspace_id,actor_id,event)
    values(s.id,auth.uid(),case when p_status='approved' and was_open then 'access_until_changed' else 'beta_access_'||p_status end);
  return jsonb_build_object('resumed',resumed);
end $$;

create or replace function public.set_member_access(p_workspace uuid,p_user uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare m public.workspace_members;
begin
  if auth.uid() is null or not public.is_platform_admin(auth.uid()) then raise exception 'access_admin_only' using errcode='42501'; end if;
  if p_status is null or p_status not in ('approved','rejected','suspended') then raise exception 'invalid_status' using errcode='22023'; end if;
  select * into m from public.workspace_members where workspace_id=p_workspace and user_id=p_user for update;
  if m.user_id is null then raise exception 'not_found' using errcode='P0002'; end if;
  if m.role='OWNER' then raise exception 'owner_via_workspace' using errcode='P0001'; end if;
  perform set_config('mafix.access_change','on',true);
  update public.workspace_members set access_status=p_status where workspace_id=p_workspace and user_id=p_user;
  perform set_config('mafix.access_change','off',true);
  insert into public.audit_logs(workspace_id,actor_id,event) values(p_workspace,auth.uid(),'member_access_'||p_status);
end $$;
revoke all on function public.set_workspace_access(uuid,text,timestamptz),public.set_member_access(uuid,uuid,text) from public,anon,service_role;
grant execute on function public.set_workspace_access(uuid,text,timestamptz),public.set_member_access(uuid,uuid,text) to authenticated;

-- 7. Browsers schrijven hier nooit rechtstreeks in; alleen de server doet dat.
--    Dit haalt ook de oude regel business_write weg (stond nog in productie,
--    zie 202610230002). Interne notities en prijzen zijn niet meer leesbaar.
drop policy if exists business_write on public.business_profiles;
revoke all on public.workspaces,public.workspace_members,public.business_profiles,public.subscriptions from anon,authenticated;
grant select on public.workspace_members,public.business_profiles,public.subscriptions to authenticated;
grant select (id,name,created_at,deleted_at,access_status,access_until) on public.workspaces to authenticated;
revoke all on public.platform_admins from anon,authenticated;
