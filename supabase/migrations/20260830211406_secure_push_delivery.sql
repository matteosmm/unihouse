-- Keep push device tokens private, make registration ownership-safe, and add
-- the delivery metadata needed to diagnose accepted-but-undelivered pushes.

alter table public.push_notification_logs
  add column if not exists receipt_id text;

create index if not exists push_notification_logs_receipt_id_idx
  on public.push_notification_logs (receipt_id)
  where receipt_id is not null;

-- Remove the legacy overload. Its presence alongside the defaulted jsonb
-- overload makes two-argument RPC calls ambiguous and bypasses token history.
drop function if exists public.update_user_push_token(uuid, text);

create or replace function public.update_user_push_token(
  user_uuid uuid,
  token text,
  device_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and (select auth.uid()) is distinct from user_uuid then
    raise exception 'You may only update your own push token'
      using errcode = '42501';
  end if;

  if token is null or length(btrim(token)) < 20 or length(token) > 4096 then
    raise exception 'Invalid push token' using errcode = '22023';
  end if;

  update public.user_push_tokens
  set active = false
  where user_id = user_uuid and active = true;

  insert into public.user_push_tokens (
    user_id,
    push_token,
    device_info,
    active,
    last_used_at
  )
  values (
    user_uuid,
    btrim(token),
    coalesce(device_data, '{}'::jsonb),
    true,
    now()
  )
  on conflict (push_token)
  do update set
    user_id = excluded.user_id,
    device_info = excluded.device_info,
    active = true,
    last_used_at = now();

  update public.users
  set push_token = btrim(token),
      push_token_updated_at = now()
  where id = user_uuid;
end;
$$;

create or replace function public.remove_user_push_token(user_uuid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and (select auth.uid()) is distinct from user_uuid then
    raise exception 'You may only remove your own push token'
      using errcode = '42501';
  end if;

  update public.user_push_tokens
  set active = false
  where user_id = user_uuid;

  update public.users
  set push_token = null,
      push_token_updated_at = now()
  where id = user_uuid;
end;
$$;

create or replace function public.get_user_push_token(user_uuid uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  token text;
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and (select auth.uid()) is distinct from user_uuid then
    raise exception 'You may only read your own push token'
      using errcode = '42501';
  end if;

  select upt.push_token
  into token
  from public.user_push_tokens as upt
  where upt.user_id = user_uuid and upt.active = true
  order by upt.last_used_at desc
  limit 1;

  if token is not null then
    return token;
  end if;

  select u.push_token
  into token
  from public.users as u
  where u.id = user_uuid;

  return token;
end;
$$;

-- The app uses this health check to avoid sending a duplicate when the
-- notifications INSERT trigger is already responsible for delivery.
create or replace function public.server_push_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1
      from public.push_delivery_config as c
      where c.id = 1
        and nullif(c.edge_function_url, '') is not null
        and nullif(c.service_role_key, '') is not null
    )
    and exists (
      select 1
      from pg_catalog.pg_trigger as t
      where t.tgrelid = 'public.notifications'::regclass
        and t.tgname = 'on_notification_created'
        and not t.tgisinternal
        and t.tgenabled <> 'D'
    );
$$;

revoke all on function public.update_user_push_token(uuid, text, jsonb) from public, anon;
revoke all on function public.remove_user_push_token(uuid) from public, anon;
revoke all on function public.get_user_push_token(uuid) from public, anon;
revoke all on function public.server_push_ready() from public, anon;

grant execute on function public.update_user_push_token(uuid, text, jsonb) to authenticated, service_role;
grant execute on function public.remove_user_push_token(uuid) to authenticated, service_role;
grant execute on function public.get_user_push_token(uuid) to authenticated, service_role;
grant execute on function public.server_push_ready() to authenticated, service_role;
