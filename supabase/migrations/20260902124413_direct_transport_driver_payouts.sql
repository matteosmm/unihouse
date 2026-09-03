begin;

-- A transport fare belongs to the driver operating the trip. Keep a verified
-- payout destination on the provider profile and snapshot it on every payment
-- attempt so changing a profile cannot redirect an in-flight fare.
alter table public.transport_providers
  add column if not exists payout_operator text,
  add column if not exists payout_name text,
  add column if not exists payout_verified_at timestamptz;

alter table public.transport_providers
  drop constraint if exists transport_providers_payout_operator_check;
alter table public.transport_providers
  add constraint transport_providers_payout_operator_check
  check (payout_operator is null or payout_operator in ('airtel', 'mtn', 'zamtel'));

alter table public.transport_payments
  add column if not exists recipient_id uuid references public.users(id) on delete restrict,
  add column if not exists payout_msisdn text,
  add column if not exists payout_operator text,
  add column if not exists recipient_name text;

alter table public.transport_payments
  drop constraint if exists transport_payments_payout_operator_check;
alter table public.transport_payments
  add constraint transport_payments_payout_operator_check
  check (payout_operator is null or payout_operator in ('airtel', 'mtn', 'zamtel'));

create table if not exists public.transport_payouts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.transport_bookings(id) on delete restrict,
  payment_id uuid not null unique references public.transport_payments(id) on delete restrict,
  provider_id uuid not null references public.users(id) on delete restrict,
  amount_ngwee integer not null check (amount_ngwee > 0),
  currency text not null default 'ZMW' check (currency = 'ZMW'),
  reference text not null unique,
  provider_ref text,
  msisdn text not null,
  operator text not null check (operator in ('airtel', 'mtn', 'zamtel')),
  recipient_name text,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'settled', 'failed')),
  failure_reason text,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  settled_at timestamptz
);

create index if not exists transport_payouts_provider_status_idx
  on public.transport_payouts (provider_id, status, created_at desc);
create index if not exists transport_payouts_status_idx
  on public.transport_payouts (status, created_at);

drop trigger if exists transport_payouts_set_updated_at on public.transport_payouts;
create trigger transport_payouts_set_updated_at
before update on public.transport_payouts
for each row execute function public.handle_updated_at_generic();

alter table public.transport_payouts enable row level security;
revoke all on table public.transport_payouts from public, anon, authenticated;
grant select on table public.transport_payouts to authenticated;

drop policy if exists "Providers can view their transport payouts" on public.transport_payouts;
create policy "Providers can view their transport payouts"
on public.transport_payouts for select to authenticated
using (provider_id = (select auth.uid()));

drop policy if exists "Staff can view transport payouts" on public.transport_payouts;
create policy "Staff can view transport payouts"
on public.transport_payouts for select to authenticated
using (
  exists (
    select 1 from public.users staff
    where staff.id = (select auth.uid())
      and staff.role in ('admin', 'minister')
  )
);

-- The app may choose which collection rails a driver accepts, but it may not
-- self-assert or replace a verified payout number. That is written only by the
-- payment edge function after Bila resolves the account holder.
revoke update (payment_phone) on public.transport_providers from authenticated;

-- Drivers cannot publish a payable schedule until the recipient account has
-- been resolved. This is enforced in the database, not only in the UI.
create or replace function public.require_transport_payout_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.transport_providers provider
    where provider.user_id = new.provider_id
      and provider.status = 'verified'
      and nullif(trim(provider.payment_phone), '') is not null
      and provider.payout_operator in ('airtel', 'mtn', 'zamtel')
      and nullif(trim(provider.payout_name), '') is not null
      and provider.payout_verified_at is not null
  ) then
    raise exception 'Verify the mobile money account that should receive transport fares before publishing a trip';
  end if;
  return new;
end;
$$;

drop trigger if exists transport_trips_require_payout_account on public.transport_trips;
create trigger transport_trips_require_payout_account
before insert on public.transport_trips
for each row execute function public.require_transport_payout_account();

-- Idempotently promotes the held seats and queues the complete fare for the
-- driver. There is intentionally no UniHouse/platform share for transport.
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
  payout_phone text;
  payout_network text;
  payout_recipient text;
  payout_reference text;
begin
  select * into payment_row
  from public.transport_payments
  where reference = p_reference
  for update;

  if payment_row.id is null then raise exception 'Transport payment not found'; end if;

  -- A webhook and a manual status check can arrive together. Ensure the payout
  -- row still exists before returning from an already-settled payment.
  if payment_row.status = 'successful' then
    return payment_row.booking_id;
  end if;

  select * into booking_row
  from public.transport_bookings
  where id = payment_row.booking_id
  for update;

  if booking_row.status not in ('held', 'payment_pending')
     or booking_row.hold_expires_at <= now() then
    raise exception 'The seat hold has expired';
  end if;

  select trip.provider_id,
         coalesce(payment_row.payout_msisdn, provider.payment_phone),
         coalesce(payment_row.payout_operator, provider.payout_operator),
         coalesce(payment_row.recipient_name, provider.payout_name, provider.display_name)
    into trip_provider_id, payout_phone, payout_network, payout_recipient
  from public.transport_trips trip
  join public.transport_providers provider on provider.user_id = trip.provider_id
  where trip.id = booking_row.trip_id;

  if trip_provider_id is null
     or nullif(trim(coalesce(payout_phone, '')), '') is null
     or payout_network not in ('airtel', 'mtn', 'zamtel') then
    raise exception 'The driver does not have a verified payout account';
  end if;

  generated_ticket := coalesce(
    booking_row.ticket_number,
    'UT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  );
  payout_reference := 'TP-' || substr(booking_row.id::text, 1, 8) || '-'
    || upper(to_hex((extract(epoch from now()))::bigint));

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

  insert into public.transport_payouts (
    booking_id, payment_id, provider_id, amount_ngwee, reference,
    msisdn, operator, recipient_name
  ) values (
    booking_row.id, payment_row.id, trip_provider_id, payment_row.amount_ngwee,
    payout_reference, trim(payout_phone), payout_network, payout_recipient
  ) on conflict (booking_id) do nothing;

  perform public.create_notification(
    booking_row.student_id,
    'booking',
    'Your transport ticket is ready',
    'Payment was verified and the full fare is being sent directly to your driver.',
    jsonb_build_object('module', 'transport', 'audience', 'student', 'booking_id', booking_row.id),
    null::text
  );
  perform public.create_notification(
    trip_provider_id,
    'payment',
    'Transport fare received',
    coalesce(booking_row.passenger_name, 'A student') || ' paid K'
      || to_char(payment_row.amount_ngwee / 100.0, 'FM999999990.00')
      || '. The full fare is being sent to your mobile money account.',
    jsonb_build_object(
      'module', 'transport',
      'audience', 'provider',
      'booking_id', booking_row.id,
      'trip_id', booking_row.trip_id,
      'amount_ngwee', payment_row.amount_ngwee
    ),
    null::text
  );

  return booking_row.id;
end;
$$;

revoke all on function public.settle_transport_payment(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.settle_transport_payment(text, text, jsonb)
  to service_role;

-- Atomically claim one payout before calling Bila. This prevents a webhook and
-- a manual payment check from initiating two transfers for the same fare.
create or replace function public.claim_transport_payout(p_booking_id uuid)
returns table (
  payout_id uuid,
  reference text,
  amount_ngwee integer,
  msisdn text,
  operator text,
  recipient_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  payout_row public.transport_payouts%rowtype;
begin
  select * into payout_row
  from public.transport_payouts
  where booking_id = p_booking_id
    and status in ('pending', 'failed')
  for update skip locked;

  if payout_row.id is null then return; end if;

  update public.transport_payouts
  set status = 'processing', failure_reason = null, updated_at = now()
  where id = payout_row.id;

  return query select payout_row.id, payout_row.reference,
    payout_row.amount_ngwee, payout_row.msisdn, payout_row.operator,
    payout_row.recipient_name;
end;
$$;

revoke all on function public.claim_transport_payout(uuid)
  from public, anon, authenticated;
grant execute on function public.claim_transport_payout(uuid) to service_role;

create or replace function public.settle_transport_payout(
  p_reference text,
  p_provider_ref text default null,
  p_success boolean default true,
  p_reason text default null,
  p_payload jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  payout_row public.transport_payouts%rowtype;
  amount_text text;
begin
  select * into payout_row
  from public.transport_payouts
  where reference = p_reference
  for update;

  if payout_row.id is null then
    raise exception 'Unknown transport payout reference %', p_reference;
  end if;
  if payout_row.status = 'settled' then return payout_row.id; end if;

  amount_text := to_char(payout_row.amount_ngwee / 100.0, 'FM999999990.00');

  if p_success then
    update public.transport_payouts
    set status = 'settled', provider_ref = coalesce(p_provider_ref, provider_ref),
        provider_payload = p_payload, failure_reason = null, settled_at = now(),
        updated_at = now()
    where id = payout_row.id;

    perform public.create_notification(
      payout_row.provider_id,
      'payment',
      'Driver payout sent',
      'K' || amount_text || ' was sent directly to your mobile money account.',
      jsonb_build_object('module', 'transport', 'payout_id', payout_row.id,
        'booking_id', payout_row.booking_id, 'amount_ngwee', payout_row.amount_ngwee),
      null::text
    );
  else
    update public.transport_payouts
    set status = 'failed', provider_ref = coalesce(p_provider_ref, provider_ref),
        failure_reason = p_reason, provider_payload = p_payload, updated_at = now()
    where id = payout_row.id;

    perform public.create_notification(
      payout_row.provider_id,
      'payment',
      'Driver payout needs attention',
      'The K' || amount_text || ' fare could not be sent: '
        || coalesce(p_reason, 'unknown error') || '. Verify your payout number.',
      jsonb_build_object('module', 'transport', 'payout_id', payout_row.id,
        'booking_id', payout_row.booking_id, 'amount_ngwee', payout_row.amount_ngwee),
      null::text
    );
  end if;

  return payout_row.id;
end;
$$;

revoke all on function public.settle_transport_payout(text, text, boolean, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.settle_transport_payout(text, text, boolean, text, jsonb)
  to service_role;

commit;
