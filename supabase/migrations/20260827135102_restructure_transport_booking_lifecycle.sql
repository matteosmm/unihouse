begin;

-- Transport providers are first-class accounts. They still use the shared
-- public.users profile so authentication, notifications and support continue
-- to work exactly like the other UniHouse account types.
alter table public.users drop constraint if exists users_role_check;
alter table public.users
  add constraint users_role_check
  check (role in ('student', 'admin', 'agent', 'minister', 'transport_provider'));

alter table public.transport_providers
  add column if not exists payment_phone text,
  add column if not exists payment_methods text[] not null default array['airtel', 'mtn']::text[];

alter table public.transport_providers
  drop constraint if exists transport_providers_payment_methods_check;
alter table public.transport_providers
  add constraint transport_providers_payment_methods_check
  check (
    cardinality(payment_methods) > 0
    and payment_methods <@ array['airtel', 'mtn', 'zamtel']::text[]
  );

alter table public.transport_trips
  add column if not exists arrival_at timestamptz;

alter table public.transport_trips
  drop constraint if exists transport_trips_arrival_after_departure_check;
alter table public.transport_trips
  add constraint transport_trips_arrival_after_departure_check
  check (arrival_at is null or arrival_at > departure_at);

-- A booking is the student's order. Individual seats live in the child table
-- so the database can reject two people attempting to hold the same seat.
alter table public.transport_bookings
  drop constraint if exists transport_bookings_status_check;

alter table public.transport_bookings
  add column if not exists passenger_name text,
  add column if not exists student_number text,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text,
  add column if not exists payment_reference text,
  add column if not exists amount_ngwee integer,
  add column if not exists hold_expires_at timestamptz,
  add column if not exists paid_at timestamptz,
  add column if not exists ticket_number text,
  add column if not exists boarded_at timestamptz,
  add column if not exists boarded_by uuid references public.users(id) on delete set null;

alter table public.transport_bookings
  add constraint transport_bookings_status_check
  check (status in (
    'held', 'payment_pending', 'pending', 'confirmed', 'declined',
    'cancelled', 'completed', 'expired'
  )),
  add constraint transport_bookings_payment_status_check
  check (payment_status in ('unpaid', 'processing', 'paid', 'failed', 'refunded')),
  add constraint transport_bookings_payment_method_check
  check (payment_method is null or payment_method in ('airtel', 'mtn', 'zamtel')),
  add constraint transport_bookings_passenger_name_check
  check (passenger_name is null or char_length(trim(passenger_name)) between 2 and 100),
  add constraint transport_bookings_student_number_check
  check (student_number is null or char_length(trim(student_number)) between 2 and 80),
  add constraint transport_bookings_amount_check
  check (amount_ngwee is null or amount_ngwee >= 0);

create unique index if not exists transport_bookings_ticket_number_key
  on public.transport_bookings (ticket_number)
  where ticket_number is not null;
create unique index if not exists transport_bookings_payment_reference_key
  on public.transport_bookings (payment_reference)
  where payment_reference is not null;

-- The previous MVP used provider-approved requests. Unpaid pending requests
-- cannot be converted into seat holds safely, so expire them and let students
-- choose an exact seat in the new flow. Preserve confirmed legacy passengers.
update public.transport_bookings
set status = 'expired', updated_at = now()
where status = 'pending';

update public.transport_bookings booking
set passenger_name = case
  when char_length(trim(coalesce(student.full_name, ''))) >= 2 then student.full_name
  else 'Student passenger'
end
from public.users student
where student.id = booking.student_id
  and booking.passenger_name is null;

drop index if exists public.transport_bookings_one_active_per_student_trip;
create unique index transport_bookings_one_active_per_student_trip
  on public.transport_bookings (trip_id, student_id)
  where status in ('held', 'payment_pending', 'pending', 'confirmed');

create table if not exists public.transport_booking_seats (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.transport_bookings(id) on delete cascade,
  trip_id uuid not null references public.transport_trips(id) on delete cascade,
  seat_number smallint not null check (seat_number between 1 and 100),
  status text not null default 'held' check (status in ('held', 'booked', 'cancelled', 'expired')),
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists transport_booking_seats_active_seat_key
  on public.transport_booking_seats (trip_id, seat_number)
  where status in ('held', 'booked');
create index if not exists transport_booking_seats_booking_idx
  on public.transport_booking_seats (booking_id);
create index if not exists transport_booking_seats_expiry_idx
  on public.transport_booking_seats (hold_expires_at)
  where status = 'held';

-- Assign deterministic seat numbers to already-confirmed MVP bookings so the
-- new seat map never presents an occupied legacy seat as available.
with legacy_seats as (
  select
    booking.id as booking_id,
    booking.trip_id,
    row_number() over (
      partition by booking.trip_id
      order by booking.created_at, booking.id, requested.seat_offset
    )::smallint as seat_number
  from public.transport_bookings booking
  cross join lateral generate_series(1, booking.seats_requested) requested(seat_offset)
  where booking.status = 'confirmed'
), valid_legacy_seats as (
  select legacy.*
  from legacy_seats legacy
  join public.transport_trips trip on trip.id = legacy.trip_id
  where legacy.seat_number <= trip.seats_total
)
insert into public.transport_booking_seats (
  booking_id, trip_id, seat_number, status, hold_expires_at
)
select booking_id, trip_id, seat_number, 'booked', null
from valid_legacy_seats
on conflict do nothing;

drop trigger if exists transport_booking_seats_set_updated_at on public.transport_booking_seats;
create trigger transport_booking_seats_set_updated_at
before update on public.transport_booking_seats
for each row execute function public.handle_updated_at_generic();

create table if not exists public.transport_payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.transport_bookings(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  provider text not null default 'bila' check (provider = 'bila'),
  reference text not null unique,
  provider_ref text,
  amount_ngwee integer not null check (amount_ngwee > 0),
  currency text not null default 'ZMW' check (currency = 'ZMW'),
  network text not null check (network in ('airtel', 'mtn', 'zamtel')),
  msisdn text not null,
  status text not null default 'pending' check (status in ('pending', 'successful', 'failed', 'cancelled')),
  provider_payload jsonb,
  failure_reason text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists transport_payments_booking_created_idx
  on public.transport_payments (booking_id, created_at desc);
create index if not exists transport_payments_student_created_idx
  on public.transport_payments (student_id, created_at desc);

drop trigger if exists transport_payments_set_updated_at on public.transport_payments;
create trigger transport_payments_set_updated_at
before update on public.transport_payments
for each row execute function public.handle_updated_at_generic();

alter table public.transport_booking_seats enable row level security;
alter table public.transport_payments enable row level security;

revoke all on table public.transport_booking_seats from anon, authenticated;
revoke all on table public.transport_payments from anon, authenticated;
grant select on table public.transport_booking_seats to authenticated;
grant select on table public.transport_payments to authenticated;

create policy "Booking participants can view their transport seats"
on public.transport_booking_seats for select to authenticated
using (
  exists (
    select 1
    from public.transport_bookings booking
    join public.transport_trips trip on trip.id = booking.trip_id
    where booking.id = transport_booking_seats.booking_id
      and (
        booking.student_id = (select auth.uid())
        or trip.provider_id = (select auth.uid())
        or (select public.is_staff())
      )
  )
);

create policy "Payment participants can view transport payments"
on public.transport_payments for select to authenticated
using (
  student_id = (select auth.uid())
  or exists (
    select 1
    from public.transport_bookings booking
    join public.transport_trips trip on trip.id = booking.trip_id
    where booking.id = transport_payments.booking_id
      and trip.provider_id = (select auth.uid())
  )
  or (select public.is_staff())
);

-- Direct booking inserts/updates cannot safely coordinate a seat map. All
-- lifecycle changes below therefore pass through atomic RPCs.
revoke insert on table public.transport_bookings from authenticated;
revoke update (status) on table public.transport_bookings from authenticated;

drop trigger if exists transport_bookings_manage_status on public.transport_bookings;
drop function if exists public.transport_manage_booking_status();

create or replace function public.expire_transport_holds(p_trip_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  released_count integer := 0;
  affected_trip record;
  released_for_trip integer;
begin
  if (select auth.uid()) is null
     and coalesce((select auth.jwt()->>'role'), '') <> 'service_role' then
    raise exception 'Authentication is required';
  end if;

  for affected_trip in
    select distinct seat.trip_id
    from public.transport_booking_seats seat
    where seat.status = 'held'
      and seat.hold_expires_at <= now()
      and (p_trip_id is null or seat.trip_id = p_trip_id)
  loop
    -- Serialise expiry with new holds/cancellations for this trip. Only the
    -- caller that actually transitions rows gets to add those seats back.
    perform 1 from public.transport_trips where id = affected_trip.trip_id for update;

    update public.transport_booking_seats
    set status = 'expired', updated_at = now()
    where trip_id = affected_trip.trip_id
      and status = 'held'
      and hold_expires_at <= now();
    get diagnostics released_for_trip = row_count;

    update public.transport_trips
    set seats_available = least(seats_total, seats_available + released_for_trip),
        status = case when status = 'full' then 'open' else status end,
        updated_at = now()
    where id = affected_trip.trip_id
      and status <> 'cancelled'
      and released_for_trip > 0;

    released_count := released_count + released_for_trip;
  end loop;

  update public.transport_bookings booking
  set status = 'expired', updated_at = now()
  where booking.status in ('held', 'payment_pending')
    and booking.hold_expires_at <= now()
    and (p_trip_id is null or booking.trip_id = p_trip_id);

  return released_count;
end;
$$;

revoke all on function public.expire_transport_holds(uuid) from public, anon;
grant execute on function public.expire_transport_holds(uuid) to authenticated, service_role;

create or replace function public.get_transport_seat_map(p_trip_id uuid)
returns table (seat_number smallint, seat_status text, hold_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_seats smallint;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication is required';
  end if;

  perform public.expire_transport_holds(p_trip_id);

  select seats_total into trip_seats
  from public.transport_trips
  where id = p_trip_id;

  if trip_seats is null then
    raise exception 'Trip not found';
  end if;

  return query
  select
    generated.seat::smallint,
    coalesce(active_seat.status, 'available')::text,
    active_seat.hold_expires_at
  from generate_series(1, trip_seats) generated(seat)
  left join public.transport_booking_seats active_seat
    on active_seat.trip_id = p_trip_id
   and active_seat.seat_number = generated.seat
   and active_seat.status in ('held', 'booked')
  order by generated.seat;
end;
$$;

revoke all on function public.get_transport_seat_map(uuid) from public, anon;
grant execute on function public.get_transport_seat_map(uuid) to authenticated;

create or replace function public.hold_transport_seats(
  p_trip_id uuid,
  p_seat_numbers smallint[],
  p_passenger_name text,
  p_student_number text,
  p_payment_method text
)
returns public.transport_bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  trip_row public.transport_trips%rowtype;
  booking_row public.transport_bookings%rowtype;
  requested_count integer;
  hold_until timestamptz := now() + interval '10 minutes';
begin
  if caller_id is null then raise exception 'Authentication is required'; end if;
  if trim(coalesce(p_passenger_name, '')) = '' then raise exception 'Passenger name is required'; end if;
  if trim(coalesce(p_student_number, '')) = '' then raise exception 'Student ID is required'; end if;
  if p_payment_method not in ('airtel', 'mtn', 'zamtel') then raise exception 'Choose a valid payment method'; end if;

  requested_count := coalesce(cardinality(p_seat_numbers), 0);
  if requested_count < 1 or requested_count > 4 then
    raise exception 'Choose between 1 and 4 seats';
  end if;
  if (select count(distinct seat) from unnest(p_seat_numbers) seat) <> requested_count then
    raise exception 'A seat can only be selected once';
  end if;

  perform public.expire_transport_holds(p_trip_id);

  select * into trip_row
  from public.transport_trips
  where id = p_trip_id
  for update;

  if trip_row.id is null or trip_row.status not in ('open', 'full') or trip_row.departure_at <= now() then
    raise exception 'This trip is no longer accepting bookings';
  end if;
  if trip_row.provider_id = caller_id then raise exception 'Providers cannot book their own trip'; end if;
  if requested_count > trip_row.seats_available then raise exception 'Not enough seats remain'; end if;
  if exists (
    select 1 from unnest(p_seat_numbers) seat
    where seat < 1 or seat > trip_row.seats_total
  ) then
    raise exception 'One or more seats are invalid';
  end if;
  if exists (
    select 1
    from public.transport_booking_seats seat
    where seat.trip_id = p_trip_id
      and seat.seat_number = any(p_seat_numbers)
      and seat.status in ('held', 'booked')
  ) then
    raise exception 'One or more seats were just taken. Refresh the seat map.';
  end if;

  insert into public.transport_bookings (
    trip_id, student_id, seats_requested, passenger_name, student_number,
    status, payment_status, payment_method, amount_ngwee, hold_expires_at
  ) values (
    p_trip_id, caller_id, requested_count, trim(p_passenger_name), trim(p_student_number),
    'held', 'unpaid', p_payment_method,
    round(trip_row.price_per_seat * 100)::integer * requested_count,
    hold_until
  ) returning * into booking_row;

  insert into public.transport_booking_seats (
    booking_id, trip_id, seat_number, status, hold_expires_at
  )
  select booking_row.id, p_trip_id, seat, 'held', hold_until
  from unnest(p_seat_numbers) seat;

  update public.transport_trips
  set seats_available = seats_available - requested_count,
      status = case when seats_available - requested_count = 0 then 'full' else 'open' end,
      updated_at = now()
  where id = p_trip_id;

  return booking_row;
exception
  when unique_violation then
    raise exception 'One or more seats were just taken. Refresh the seat map.';
end;
$$;

revoke all on function public.hold_transport_seats(uuid, smallint[], text, text, text) from public, anon;
grant execute on function public.hold_transport_seats(uuid, smallint[], text, text, text) to authenticated;

create or replace function public.cancel_transport_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  booking_row public.transport_bookings%rowtype;
  trip_provider_id uuid;
  released integer;
begin
  select * into booking_row
  from public.transport_bookings booking
  where booking.id = p_booking_id
  for update;

  select trip.provider_id into trip_provider_id
  from public.transport_trips trip
  where trip.id = booking_row.trip_id;

  if booking_row.id is null then raise exception 'Booking not found'; end if;
  if caller_id <> booking_row.student_id
     and caller_id <> trip_provider_id
     and not (select public.is_staff()) then
    raise exception 'Not authorised';
  end if;
  if booking_row.status not in ('held', 'payment_pending', 'pending', 'confirmed') then
    raise exception 'This booking cannot be cancelled';
  end if;
  if booking_row.boarded_at is not null then raise exception 'A boarded passenger cannot be cancelled'; end if;

  update public.transport_booking_seats
  set status = 'cancelled', updated_at = now()
  where booking_id = p_booking_id and status in ('held', 'booked');
  get diagnostics released = row_count;

  update public.transport_bookings
  set status = 'cancelled', updated_at = now()
  where id = p_booking_id;

  update public.transport_trips
  set seats_available = least(seats_total, seats_available + released),
      status = case when status = 'full' then 'open' else status end,
      updated_at = now()
  where id = booking_row.trip_id and status <> 'cancelled';
end;
$$;

revoke all on function public.cancel_transport_booking(uuid) from public, anon;
grant execute on function public.cancel_transport_booking(uuid) to authenticated;

create or replace function public.cancel_transport_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.transport_trips trip
    where trip.id = p_trip_id
      and (trip.provider_id = caller_id or (select public.is_staff()))
  ) then raise exception 'Not authorised'; end if;

  update public.transport_booking_seats
  set status = 'cancelled', updated_at = now()
  where trip_id = p_trip_id and status in ('held', 'booked');

  update public.transport_bookings
  set status = 'cancelled', updated_at = now()
  where trip_id = p_trip_id and status in ('held', 'payment_pending', 'pending', 'confirmed');

  update public.transport_trips
  set status = 'cancelled', seats_available = seats_total, updated_at = now()
  where id = p_trip_id;
end;
$$;

revoke all on function public.cancel_transport_trip(uuid) from public, anon;
grant execute on function public.cancel_transport_trip(uuid) to authenticated;

-- Called only from the verified payment edge function/service role. It is
-- idempotent so a webhook and a manual status check can arrive together.
create or replace function public.settle_transport_payment(
  p_reference text,
  p_provider_ref text default null,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment_row public.transport_payments%rowtype;
  booking_row public.transport_bookings%rowtype;
  generated_ticket text;
  trip_provider_id uuid;
begin
  select * into payment_row
  from public.transport_payments
  where reference = p_reference
  for update;

  if payment_row.id is null then raise exception 'Transport payment not found'; end if;
  if payment_row.status = 'successful' then return payment_row.booking_id; end if;

  select * into booking_row
  from public.transport_bookings
  where id = payment_row.booking_id
  for update;

  if booking_row.status not in ('held', 'payment_pending')
     or booking_row.hold_expires_at <= now() then
    raise exception 'The seat hold has expired';
  end if;

  generated_ticket := coalesce(
    booking_row.ticket_number,
    'UT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  );

  update public.transport_payments
  set status = 'successful', provider_ref = p_provider_ref,
      provider_payload = p_payload, completed_at = now(), updated_at = now()
  where id = payment_row.id;

  update public.transport_booking_seats
  set status = 'booked', hold_expires_at = null, updated_at = now()
  where booking_id = booking_row.id and status = 'held';

  update public.transport_bookings
  set status = 'confirmed', payment_status = 'paid', payment_reference = p_reference,
      paid_at = now(), ticket_number = generated_ticket, hold_expires_at = null,
      updated_at = now()
  where id = booking_row.id;

  select provider_id into trip_provider_id
  from public.transport_trips
  where id = booking_row.trip_id;

  perform public.create_notification(
    booking_row.student_id,
    'booking',
    'Your transport ticket is ready',
    'Payment was verified. Open My bookings to show your digital ticket when boarding.',
    jsonb_build_object('module', 'transport', 'audience', 'student', 'booking_id', booking_row.id)
  );
  perform public.create_notification(
    trip_provider_id,
    'booking',
    'Paid passenger added',
    coalesce(booking_row.passenger_name, 'A student') || ' is now on your passenger list.',
    jsonb_build_object('module', 'transport', 'audience', 'provider', 'booking_id', booking_row.id, 'trip_id', booking_row.trip_id)
  );

  return booking_row.id;
end;
$$;

revoke all on function public.settle_transport_payment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.settle_transport_payment(text, text, jsonb) to service_role;

create or replace function public.confirm_transport_boarding(p_booking_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  confirmed_at timestamptz;
begin
  if not exists (
    select 1
    from public.transport_bookings booking
    join public.transport_trips trip on trip.id = booking.trip_id
    where booking.id = p_booking_id
      and booking.status = 'confirmed'
      and booking.payment_status = 'paid'
      and (trip.provider_id = caller_id or (select public.is_staff()))
  ) then raise exception 'Paid ticket not found on this provider manifest'; end if;

  update public.transport_bookings
  set boarded_at = coalesce(boarded_at, now()),
      boarded_by = coalesce(boarded_by, caller_id),
      updated_at = now()
  where id = p_booking_id
  returning boarded_at into confirmed_at;

  perform public.create_notification(
    (select student_id from public.transport_bookings where id = p_booking_id),
    'booking',
    'Boarding confirmed',
    'The transport provider confirmed that you are on the passenger list.',
    jsonb_build_object('module', 'transport', 'audience', 'student', 'booking_id', p_booking_id)
  );

  return confirmed_at;
end;
$$;

revoke all on function public.confirm_transport_boarding(uuid) from public, anon;
grant execute on function public.confirm_transport_boarding(uuid) to authenticated;

-- The provider profile and schedule mutations now carry the extra fields.
grant update (payment_phone, payment_methods) on table public.transport_providers to authenticated;
grant update (arrival_at) on table public.transport_trips to authenticated;

commit;
