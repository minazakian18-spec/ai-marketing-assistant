-- Save the optimistic version and its consent side effects together.
create or replace function public.save_workspace_with_unsubscribes(
  p_workspace uuid, p_version bigint, p_data jsonb, p_unsubscribes jsonb
) returns bigint language plpgsql set search_path = '' as $$
declare
  item record;
  subscriber uuid;
begin
  update public.business_profiles
     set data = p_data, version = p_version + 1, updated_at = now()
   where workspace_id = p_workspace and version = p_version;
  if not found then return null; end if;

  for item in
    select * from jsonb_to_recordset(p_unsubscribes) as u(email text, hash text)
    order by email
  loop
    update public.newsletter_subscribers
       set status = 'unsubscribed', unsubscribed_at = now(), confirm_token_hash = null,
           confirm_expires_at = null, updated_at = now(), synced_at = null
     where workspace_id = p_workspace and email_normalized = item.email and status <> 'unsubscribed'
     returning id into subscriber;
    if found then
      insert into public.newsletter_consent_events (workspace_id, subscriber_id, event, method)
      values (p_workspace, subscriber, 'unsubscribe', 'mavix_user');
    end if;
    insert into public.email_suppressions (workspace_id, email_hash, reason)
    values (p_workspace, item.hash, case when subscriber is null then 'manual' else 'unsubscribed' end)
    on conflict (workspace_id, email_hash) do nothing;
  end loop;
  return p_version + 1;
end;
$$;
revoke all on function public.save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb)
  to service_role;
