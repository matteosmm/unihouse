begin;

create table public.transport_providers (
  user_id uuid primary key references public.users(id) on delete cascade,
  provider_type text not null check (provider_type in ('student_driver', 'taxi_driver', 'minibus_operator')),
  display_name text not null check (char_length(trim(display_name)) between 2 and 100),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'suspended')),
  verification_notes text,
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'verified' and verified_by is not null and verified_at is not null)
    or status <> 'verified'
  )
);

comment on table public.transport_providers is
  'Public-safe transport provider profile and staff verification state.';

create table public.transport_provider_verifications (
  user_id uuid primary key references public.transport_providers(user_id) on delete cascade,
  identity_number text not null check (char_length(trim(identity_number)) >= 5),
  drivers_license_number text not null check (char_length(trim(drivers_license_number)) >= 5),
  supporting_document_url text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.transport_provider_verifications is
  'Private identity and licence details visible only to the applicant and staff.';

create table public.transport_vehicles (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.transport_providers(user_id) on delete cascade,
  make text not null check (char_length(trim(make)) between 2 and 60),
  model text not null check (char_length(trim(model)) between 1 and 60),
  color text not null check (char_length(trim(color)) between 2 and 40),
  registration_number text not null unique check (char_length(trim(registration_number)) between 3 and 20),
  capacity smallint not null check (capacity between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transport_trips (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.transport_providers(user_id) on delete cascade,
  vehicle_id uuid not null references public.transport_vehicles(id) on delete restrict,
  origin text not null check (char_length(trim(origin)) between 2 and 120),
  destination text not null check (char_length(trim(destination)) between 2 and 120),
  pickup_area text not null check (char_length(trim(pickup_area)) between 2 and 160),
  departure_at timestamptz not null,
  price_per_seat numeric(10, 2) not null default 0 check (price_per_seat >= 0),
  currency text not null default 'ZMW' check (currency = 'ZMW'),
  seats_total smallint not null check (seats_total between 1 and 100),
  seats_available smallint not null check (seats_available between 0 and seats_total),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'open' check (status in ('open', 'full', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transport_bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.transport_trips(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  seats_requested smallint not null default 1 check (seats_requested between 1 and 4),
  pickup_note text check (pickup_note is null or char_length(pickup_note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index transport_bookings_one_active_per_student_trip
  on public.transport_bookings (trip_id, student_id)
  where status in ('pending', 'confirmed');
create index transport_providers_status_idx on public.transport_providers (status);
create index transport_vehicles_provider_active_idx on public.transport_vehicles (provider_id, is_active);
create index transport_trips_catalog_idx on public.transport_trips (status, departure_at);
create index transport_trips_provider_departure_idx on public.transport_trips (provider_id, departure_at desc);
create index transport_trips_vehicle_id_idx on public.transport_trips (vehicle_id);
create index transport_bookings_student_created_idx on public.transport_bookings (student_id, created_at desc);
create index transport_bookings_trip_status_idx on public.transport_bookings (trip_id, status);

create trigger transport_providers_set_updated_at
before update on public.transport_providers
for each row execute function public.handle_updated_at_generic();

create trigger transport_provider_verifications_set_updated_at
before update on public.transport_provider_verifications
for each row execute function public.handle_updated_at_generic();

create trigger transport_vehicles_set_updated_at
before update on public.transport_vehicles
for each row execute function public.handle_updated_at_generic();

create trigger transport_trips_set_updated_at
before update on public.transport_trips
for each row execute function public.handle_updated_at_generic();

create or replace function public.transport_manage_booking_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  trip_row public.transport_trips%rowtype;
begin
  if new.status = old.status then
    return new;
  end if;

  if not (
    (old.status = 'pending' and new.status in ('confirmed', 'declined', 'cancelled'))
    or (old.status = 'confirmed' and new.status in ('cancelled', 'completed'))
  ) then
    raise exception 'Invalid booking status transition from % to %', old.status, new.status;
  end if;

  if new.status = 'confirmed' then
    select * into trip_row
    from public.transport_trips
    where id = new.trip_id
    for update;

    if trip_row.status not in ('open', 'full') or trip_row.departure_at <= now() then
      raise exception 'This trip is no longer accepting bookings';
    end if;

    if trip_row.seats_available < new.seats_requested then
      raise exception 'Not enough seats remain on this trip';
    end if;

    update public.transport_trips
    set
      seats_available = seats_available - new.seats_requested,
      status = case when seats_available - new.seats_requested = 0 then 'full' else 'open' end,
      updated_at = now()
    where id = new.trip_id;
  elsif old.status = 'confirmed' and new.status = 'cancelled' then
    update public.transport_trips
    set
      seats_available = least(seats_total, seats_available + old.seats_requested),
      status = case when status = 'full' then 'open' else status end,
      updated_at = now()
    where id = old.trip_id
      and status <> 'cancelled';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.transport_manage_booking_status() from public, anon, authenticated;

create trigger transport_bookings_manage_status
before update of status on public.transport_bookings
for each row execute function public.transport_manage_booking_status();

create trigger transport_bookings_set_updated_at
before update on public.transport_bookings
for each row execute function public.handle_updated_at_generic();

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
security invoker
set search_path = public, pg_temp
as $$
declare
  applicant_id uuid := (select auth.uid());
  vehicle_id uuid;
begin
  if applicant_id is null then
    raise exception 'Authentication is required';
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

alter table public.transport_providers enable row level security;
alter table public.transport_provider_verifications enable row level security;
alter table public.transport_vehicles enable row level security;
alter table public.transport_trips enable row level security;
alter table public.transport_bookings enable row level security;

create policy "Authenticated users can view safe transport provider profiles"
on public.transport_providers for select to authenticated
using (
  status = 'verified'
  or user_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Users can submit their own transport provider profile"
on public.transport_providers for insert to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and verified_by is null
  and verified_at is null
);

create policy "Staff can review transport provider profiles"
on public.transport_providers for update to authenticated
using ((select public.is_staff()))
with check ((select public.is_staff()));

create policy "Applicants and staff can view transport verification documents"
on public.transport_provider_verifications for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Applicants can submit transport verification documents"
on public.transport_provider_verifications for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.transport_providers provider
    where provider.user_id = (select auth.uid())
      and provider.status = 'pending'
  )
);

create policy "Pending applicants and staff can update verification documents"
on public.transport_provider_verifications for update to authenticated
using (
  (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.transport_providers provider
      where provider.user_id = (select auth.uid()) and provider.status = 'pending'
    )
  )
  or (select public.is_staff())
)
with check (
  user_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Authenticated users can view active verified vehicles"
on public.transport_vehicles for select to authenticated
using (
  provider_id = (select auth.uid())
  or (select public.is_staff())
  or (
    is_active
    and exists (
      select 1 from public.transport_providers provider
      where provider.user_id = transport_vehicles.provider_id
        and provider.status = 'verified'
    )
  )
);

create policy "Applicants can register their own vehicles"
on public.transport_vehicles for insert to authenticated
with check (
  provider_id = (select auth.uid())
  and exists (
    select 1 from public.transport_providers provider
    where provider.user_id = (select auth.uid())
      and provider.status in ('pending', 'verified')
  )
);

create policy "Providers and staff can update vehicles"
on public.transport_vehicles for update to authenticated
using (
  provider_id = (select auth.uid())
  or (select public.is_staff())
)
with check (
  provider_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Authenticated users can view transport trips"
on public.transport_trips for select to authenticated
using (true);

create policy "Verified providers can publish trips"
on public.transport_trips for insert to authenticated
with check (
  provider_id = (select auth.uid())
  and status = 'open'
  and seats_available = seats_total
  and departure_at > now()
  and exists (
    select 1 from public.transport_providers provider
    where provider.user_id = (select auth.uid()) and provider.status = 'verified'
  )
  and exists (
    select 1 from public.transport_vehicles vehicle
    where vehicle.id = vehicle_id
      and vehicle.provider_id = (select auth.uid())
      and vehicle.is_active
      and seats_total <= vehicle.capacity
  )
);

create policy "Providers and staff can update trips"
on public.transport_trips for update to authenticated
using (
  provider_id = (select auth.uid())
  or (select public.is_staff())
)
with check (
  provider_id = (select auth.uid())
  or (select public.is_staff())
);

create policy "Booking participants and staff can view transport bookings"
on public.transport_bookings for select to authenticated
using (
  student_id = (select auth.uid())
  or (select public.is_staff())
  or exists (
    select 1 from public.transport_trips trip
    where trip.id = transport_bookings.trip_id
      and trip.provider_id = (select auth.uid())
  )
);

create policy "Students can request available transport seats"
on public.transport_bookings for insert to authenticated
with check (
  student_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.transport_trips trip
    where trip.id = trip_id
      and trip.provider_id <> (select auth.uid())
      and trip.status = 'open'
      and trip.departure_at > now()
      and trip.seats_available >= seats_requested
  )
);

create policy "Authorized users can update transport booking status"
on public.transport_bookings for update to authenticated
using (
  (select public.is_staff())
  or exists (
    select 1 from public.transport_trips trip
    where trip.id = transport_bookings.trip_id
      and trip.provider_id = (select auth.uid())
  )
  or (
    student_id = (select auth.uid())
    and status in ('pending', 'confirmed')
  )
)
with check (
  (select public.is_staff())
  or exists (
    select 1 from public.transport_trips trip
    where trip.id = transport_bookings.trip_id
      and trip.provider_id = (select auth.uid())
  )
  or (
    student_id = (select auth.uid())
    and status = 'cancelled'
  )
);

revoke all on table public.transport_providers from anon;
revoke all on table public.transport_provider_verifications from anon;
revoke all on table public.transport_vehicles from anon;
revoke all on table public.transport_trips from anon;
revoke all on table public.transport_bookings from anon;
revoke all on table public.transport_providers from authenticated;
revoke all on table public.transport_provider_verifications from authenticated;
revoke all on table public.transport_vehicles from authenticated;
revoke all on table public.transport_trips from authenticated;
revoke all on table public.transport_bookings from authenticated;

grant select, insert on table public.transport_providers to authenticated;
grant update (status, verification_notes, verified_by, verified_at) on table public.transport_providers to authenticated;
grant select, insert on table public.transport_provider_verifications to authenticated;
grant update (identity_number, drivers_license_number, supporting_document_url) on table public.transport_provider_verifications to authenticated;
grant select, insert on table public.transport_vehicles to authenticated;
grant update (make, model, color, registration_number, capacity, is_active) on table public.transport_vehicles to authenticated;
grant select, insert on table public.transport_trips to authenticated;
grant update (origin, destination, pickup_area, departure_at, price_per_seat, notes, status) on table public.transport_trips to authenticated;
grant select, insert on table public.transport_bookings to authenticated;
grant update (status) on table public.transport_bookings to authenticated;

commit;
