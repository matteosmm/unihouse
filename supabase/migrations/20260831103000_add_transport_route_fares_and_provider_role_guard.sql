begin;

-- A provider-owned catalogue of the prices students can expect between
-- pickup and destination points. Trips can reuse these routes while keeping
-- their own price snapshot for completed bookings and tickets.
create table public.transport_route_fares (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.transport_providers(user_id) on delete cascade,
  pickup_location text not null check (char_length(trim(pickup_location)) between 2 and 120),
  destination text not null check (char_length(trim(destination)) between 2 and 120),
  price_per_seat numeric(10, 2) not null check (price_per_seat > 0),
  currency text not null default 'ZMW' check (currency = 'ZMW'),
  estimated_duration_minutes integer check (
    estimated_duration_minutes is null
    or estimated_duration_minutes between 5 and 1440
  ),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transport_route_fares_distinct_points_check
    check (lower(trim(pickup_location)) <> lower(trim(destination)))
);

create unique index transport_route_fares_provider_route_uidx
  on public.transport_route_fares (
    provider_id,
    lower(trim(pickup_location)),
    lower(trim(destination))
  );

create index transport_route_fares_active_route_idx
  on public.transport_route_fares (is_active, pickup_location, destination);

create trigger transport_route_fares_set_updated_at
before update on public.transport_route_fares
for each row execute function public.handle_updated_at_generic();

alter table public.transport_route_fares enable row level security;

create policy "Students can view active transport fares"
on public.transport_route_fares
for select
to authenticated
using (
  is_active
  or provider_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Verified providers can create route fares"
on public.transport_route_fares
for insert
to authenticated
with check (
  provider_id = (select auth.uid())
  and exists (
    select 1
    from public.transport_providers provider
    join public.users account on account.id = provider.user_id
    where provider.user_id = (select auth.uid())
      and provider.status = 'verified'
      and account.role = 'transport_provider'
  )
);

create policy "Verified providers can update their route fares"
on public.transport_route_fares
for update
to authenticated
using (
  provider_id = (select auth.uid())
  and exists (
    select 1
    from public.transport_providers provider
    join public.users account on account.id = provider.user_id
    where provider.user_id = (select auth.uid())
      and provider.status = 'verified'
      and account.role = 'transport_provider'
  )
)
with check (
  provider_id = (select auth.uid())
  and exists (
    select 1
    from public.transport_providers provider
    join public.users account on account.id = provider.user_id
    where provider.user_id = (select auth.uid())
      and provider.status = 'verified'
      and account.role = 'transport_provider'
  )
);

create policy "Verified providers can delete their route fares"
on public.transport_route_fares
for delete
to authenticated
using (
  provider_id = (select auth.uid())
  and exists (
    select 1
    from public.transport_providers provider
    join public.users account on account.id = provider.user_id
    where provider.user_id = (select auth.uid())
      and provider.status = 'verified'
      and account.role = 'transport_provider'
  )
);

revoke all on table public.transport_route_fares from anon, authenticated;
grant select, insert, update, delete on table public.transport_route_fares to authenticated;

-- Provider applications are selected at account registration. A student or
-- agent account cannot turn itself into a provider later through the RPC or a
-- direct profile insert.
drop policy if exists "Users can submit their own transport provider profile"
  on public.transport_providers;

create policy "Registered provider accounts can submit their profile"
on public.transport_providers
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and verified_by is null
  and verified_at is null
  and exists (
    select 1
    from public.users account
    where account.id = (select auth.uid())
      and account.role = 'transport_provider'
  )
);

create or replace function public.submit_transport_provider_application(
  p_provider_type text,
  p_display_name text,
  p_identity_number text,
  p_drivers_license_number text,
  p_vehicle_make text,
  p_vehicle_model text,
  p_vehicle_color text,
  p_registration_number text,
  p_vehicle_capacity smallint
)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  applicant_id uuid := (select auth.uid());
  vehicle_id uuid;
begin
  if applicant_id is null then
    raise exception 'Authentication is required';
  end if;

  if not exists (
    select 1
    from public.users account
    where account.id = applicant_id
      and account.role = 'transport_provider'
  ) then
    raise exception 'A transport provider account must be selected during registration';
  end if;

  insert into public.transport_providers (user_id, provider_type, display_name)
  values (applicant_id, p_provider_type, trim(p_display_name));

  insert into public.transport_provider_verifications (
    user_id,
    identity_number,
    drivers_license_number
  ) values (
    applicant_id,
    trim(p_identity_number),
    trim(p_drivers_license_number)
  );

  insert into public.transport_vehicles (
    provider_id,
    make,
    model,
    color,
    registration_number,
    capacity
  ) values (
    applicant_id,
    trim(p_vehicle_make),
    trim(p_vehicle_model),
    trim(p_vehicle_color),
    upper(trim(p_registration_number)),
    p_vehicle_capacity
  ) returning id into vehicle_id;

  return vehicle_id;
end;
$$;

revoke all on function public.submit_transport_provider_application(
  text, text, text, text, text, text, text, text, smallint
) from public, anon;
grant execute on function public.submit_transport_provider_application(
  text, text, text, text, text, text, text, text, smallint
) to authenticated;

commit;
