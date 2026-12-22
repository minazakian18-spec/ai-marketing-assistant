-- Zelftest voor 20261222120000_owner_access.sql. Alleen in een lege testdatabase
-- uitvoeren (nooit in productie). Stopt met een fout zodra iets niet klopt.
begin;
create function pg_temp.login(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub',coalesce(u::text,''),true) $$;
create function pg_temp.fails(q text, expect text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not like '%'||expect||'%' then raise exception 'andere fout: % (verwacht %)',sqlerrm,expect; end if; return;
  end;
  raise exception 'had moeten mislukken: %',q;
end $$;
grant usage on schema public to authenticated,service_role,anon;
grant all on all tables in schema public to service_role;
grant select,insert,update on auth.users to supabase_auth_admin;

-- Aanmelden gaat via Supabase Auth.
set session authorization supabase_auth_admin;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-00000000000a','beheer@x.test',now()),
 ('00000000-0000-4000-8000-00000000000b','klant@x.test',now()),
 ('00000000-0000-4000-8000-00000000000c','collega@x.test',now()),
 ('00000000-0000-4000-8000-00000000000d','nepbeheer@x.test',null);
set session authorization postgres;
insert into public.platform_admins(user_id) values('00000000-0000-4000-8000-00000000000a'),('00000000-0000-4000-8000-00000000000d');
create temp table ids as select u.email, m.workspace_id w, u.id u from auth.users u join public.workspace_members m on m.user_id=u.id;
grant select on ids to public;
create function pg_temp.w(e text) returns uuid language sql as $$ select w from ids where email=e||'@x.test' $$;
create function pg_temp.u(e text) returns uuid language sql as $$ select u from ids where email=e||'@x.test' $$;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FOUT: %',m; end if; end $$;

select pg_temp.ok((select count(*)=4 and bool_and(access_status='pending') from public.workspaces),'nieuw account wacht');
select pg_temp.ok((select bool_and(access_status='approved') from public.workspace_members),'eigenaar van eigen werkruimte');

-- De server (service_role) kan de toegang niet zelf wijzigen.
set session authorization authenticator;
set role service_role;
select pg_temp.fails(format('update public.workspaces set access_status=''approved'' where id=%L',pg_temp.w('klant')),'access_admin_only');
select pg_temp.fails(format('update public.workspaces set access_until=now() where id=%L',pg_temp.w('klant')),'access_admin_only');
select pg_temp.fails(format('insert into public.platform_admins values(%L)',pg_temp.u('klant')),'access_admin_only');
select pg_temp.fails(format('update public.workspaces set deleted_at=now() where id=%L',pg_temp.w('beheer')),'admin_workspace');
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'')',pg_temp.w('klant')),'permission denied');
update public.workspaces set ai_monthly_token_limit=5 where id=pg_temp.w('klant');
insert into public.workspaces(id,name,access_status) values('00000000-0000-4000-8000-0000000000ff','stiekem','approved');
select pg_temp.ok((select access_status='pending' from public.workspaces where name='stiekem'),'nieuwe werkruimte is nooit direct open');

-- Klant en beheerder zonder bevestigd adres kunnen geen toegang geven.
set role authenticated;
select pg_temp.login(pg_temp.u('klant'));
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'')',pg_temp.w('klant')),'access_admin_only');
select pg_temp.fails(format('select public.set_member_access(%L,%L,''approved'')',pg_temp.w('klant'),pg_temp.u('klant')),'access_admin_only');
select pg_temp.fails('update public.business_profiles set data=''{}''','permission denied');
select pg_temp.fails('update public.workspaces set access_status=''approved''','permission denied');
select pg_temp.fails('select admin_note from public.workspaces','permission denied');
select pg_temp.ok((select count(*)=0 from public.business_profiles),'wachtend: niets te lezen');
select pg_temp.login(pg_temp.u('nepbeheer'));
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'')',pg_temp.w('klant')),'access_admin_only');
select pg_temp.login(null);
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'')',pg_temp.w('klant')),'access_admin_only');

-- De beheerder zelf: altijd open, nooit te sluiten.
select pg_temp.login(pg_temp.u('beheer'));
select pg_temp.ok(public.member_role(pg_temp.w('beheer'))='OWNER','beheerder komt altijd binnen');
select pg_temp.fails(format('select public.set_workspace_access(%L,''suspended'')',pg_temp.w('beheer')),'admin_workspace');
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'',now()+interval ''1 day'')',pg_temp.w('beheer')),'admin_workspace');
select pg_temp.fails(format('select public.set_workspace_access(%L,''approved'',now()-interval ''1 day'')',pg_temp.w('klant')),'invalid_until');
select pg_temp.fails(format('select public.set_workspace_access(%L,''pending'')',pg_temp.w('klant')),'invalid_status');
select pg_temp.ok((public.set_workspace_access(pg_temp.w('klant'),'approved',now()+interval '30 days')->>'resumed')::boolean,'toegang geven');
select pg_temp.ok(not (public.set_workspace_access(pg_temp.w('klant'),'approved',null)->>'resumed')::boolean,'einddatum wijzigen is geen nieuwe start');
select pg_temp.login(pg_temp.u('klant'));
select pg_temp.ok((select count(*)=1 from public.business_profiles),'met toegang: eigen gegevens');

-- Uitgenodigde collega wacht op de beheerder.
set role service_role;
insert into public.workspace_invites(workspace_id,email,role,token_hash,expires_at) values(pg_temp.w('klant'),'collega@x.test','ADMIN','h',now()+interval '1 day');
select public.accept_invitation('h',pg_temp.u('collega'),'collega@x.test');
select pg_temp.fails(format('update public.workspace_members set access_status=''approved'' where user_id=%L',pg_temp.u('collega')),'access_admin_only');
set role authenticated;
select pg_temp.login(pg_temp.u('collega'));
select pg_temp.ok(public.member_role(pg_temp.w('klant')) is null,'collega wacht');
select pg_temp.login(pg_temp.u('beheer'));
select pg_temp.fails(format('select public.set_member_access(%L,%L,''suspended'')',pg_temp.w('klant'),pg_temp.u('klant')),'owner_via_workspace');
select public.set_member_access(pg_temp.w('klant'),pg_temp.u('collega'),'approved');
select pg_temp.login(pg_temp.u('collega'));
select pg_temp.ok(public.member_role(pg_temp.w('klant'))='ADMIN','collega heeft toegang');

-- Intrekken en verlopen sluiten iedereen in de werkruimte af; gegevens blijven.
select pg_temp.login(pg_temp.u('beheer'));
select public.set_workspace_access(pg_temp.w('klant'),'suspended');
select pg_temp.login(pg_temp.u('collega'));
select pg_temp.ok(public.member_role(pg_temp.w('klant')) is null,'ingetrokken');
set session authorization postgres;
select pg_temp.ok((select count(*)=1 from public.business_profiles where workspace_id=pg_temp.w('klant')),'gegevens blijven');
update public.workspaces set access_status='approved',access_until=now()-interval '1 minute' where id=pg_temp.w('klant');
set session authorization authenticator; set role authenticated;
select pg_temp.login(pg_temp.u('klant'));
select pg_temp.ok(public.member_role(pg_temp.w('klant')) is null,'verlopen');
select pg_temp.login(pg_temp.u('beheer'));
select pg_temp.ok((public.set_workspace_access(pg_temp.w('klant'),'approved')->>'resumed')::boolean,'na verlopen: nieuwe start');
set session authorization postgres;
select pg_temp.ok((select access_from=now() and access_until is null from public.workspaces where id=pg_temp.w('klant')),'nieuwe start vastgelegd');
select pg_temp.ok((select count(*)>=5 from public.audit_logs where event like 'beta_access_%' or event like '%access%'),'alles in het logboek');
rollback;
