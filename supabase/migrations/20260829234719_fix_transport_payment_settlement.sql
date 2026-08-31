-- PostgREST cannot resolve overloaded functions when default arguments make
-- multiple signatures match. Keep the canonical notification function with
-- action_url support and remove the legacy five-argument overload.
drop function if exists public.create_notification(uuid, text, text, text, jsonb);

-- Keep payment settlement idempotent and call the canonical notification
-- function with all six arguments so a legacy overload can never make payment
-- verification ambiguous again.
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
    jsonb_build_object('module', 'transport', 'audience', 'student', 'booking_id', booking_row.id),
    null::text
  );
  perform public.create_notification(
    trip_provider_id,
    'booking',
    'Paid passenger added',
    coalesce(booking_row.passenger_name, 'A student') || ' is now on your passenger list.',
    jsonb_build_object(
      'module', 'transport',
      'audience', 'provider',
      'booking_id', booking_row.id,
      'trip_id', booking_row.trip_id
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

-- Let the provider dashboard receive paid-booking updates immediately. RLS on
-- transport_bookings still limits each subscriber to authorised rows.
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'transport_bookings'
  ) then
    alter publication supabase_realtime add table public.transport_bookings;
  end if;
end;
$$;
