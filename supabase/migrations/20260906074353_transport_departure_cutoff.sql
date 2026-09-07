-- Use database wall-clock time after acquiring locks, never a device's clock.
create function public.guard_transport_hold_departure()
returns trigger language plpgsql security definer set search_path='' as $$
declare trip public.transport_trips%rowtype;
begin
  if new.status not in ('held','payment_pending') then return new; end if;
  select * into trip from public.transport_trips where id=new.trip_id for update;
  if trip.id is null or trip.status not in ('open','full') or trip.departure_at<=clock_timestamp() then
    raise exception using errcode='P0001', message='Booking closed: this trip has reached its scheduled departure time or is no longer available.';
  end if;
  new.hold_expires_at:=least(coalesce(new.hold_expires_at,clock_timestamp()+interval '10 minutes'),trip.departure_at);
  return new;
end $$;
revoke all on function public.guard_transport_hold_departure() from public,anon,authenticated;
create trigger transport_hold_departure_guard before insert on public.transport_bookings
for each row execute function public.guard_transport_hold_departure();

-- Payment creation and the booking transition are one transaction. Serialize
-- with cancellation/settlement using their trip -> booking -> payment lock order.
create function public.guard_transport_payment_departure()
returns trigger language plpgsql security definer set search_path='' as $$
declare trip public.transport_trips%rowtype; booking public.transport_bookings%rowtype;
begin
  if new.status<>'pending' then return new; end if;
  select t.* into trip from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id
    where b.id=new.booking_id for update of t;
  select * into booking from public.transport_bookings where id=new.booking_id for update;
  if trip.id is null or trip.status not in ('open','full') or trip.departure_at<=clock_timestamp() then
    raise exception using errcode='P0001', message='Booking closed: this trip has reached its scheduled departure time or is no longer available.';
  end if;
  if booking.status not in ('held','payment_pending') or booking.hold_expires_at is null
    or booking.hold_expires_at<=clock_timestamp() then
    raise exception using errcode='P0001', message='This seat hold is no longer payable.';
  end if;
  if new.student_id<>booking.student_id or new.amount_ngwee<>booking.amount_ngwee then
    raise exception 'Payment does not match this booking';
  end if;
  if exists(select 1 from public.transport_payments where booking_id=booking.id and status in ('pending','successful')) then
    raise exception using errcode='P0001', message='A payment already exists for this booking. Check its status instead of paying again.';
  end if;
  update public.transport_bookings set status='payment_pending',payment_status='processing',
    payment_method=new.network,payment_reference=new.reference,
    hold_expires_at=least(hold_expires_at,trip.departure_at),updated_at=now() where id=booking.id;
  return new;
end $$;
revoke all on function public.guard_transport_payment_departure() from public,anon,authenticated;
create trigger transport_payment_departure_guard before insert on public.transport_payments
for each row execute function public.guard_transport_payment_departure();

-- Existing holds must not run beyond departure either. Do not change paid tickets.
update public.transport_bookings b set hold_expires_at=t.departure_at
from public.transport_trips t where b.trip_id=t.id and b.status in ('held','payment_pending')
  and b.hold_expires_at>t.departure_at;

create or replace function public.settle_transport_payment(p_reference text,p_provider_ref text default null,p_payload jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare payment public.transport_payments%rowtype; booking public.transport_bookings%rowtype; trip public.transport_trips%rowtype; released integer;
begin
  select * into payment from public.transport_payments where reference=p_reference;
  if payment.id is null then raise exception 'Transport payment not found'; end if;
  select t.* into trip from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id where b.id=payment.booking_id for update of t;
  select * into booking from public.transport_bookings where id=payment.booking_id for update;
  select * into payment from public.transport_payments where id=payment.id for update;
  if payment.status='successful' then return booking.id; end if;
  if booking.status in ('cancelled','expired','declined') or trip.status not in ('open','full')
    or trip.departure_at<=clock_timestamp()
    or (booking.status in ('held','payment_pending') and (booking.hold_expires_at is null or booking.hold_expires_at<=clock_timestamp())) then
    update public.transport_payments set status='successful',provider_ref=p_provider_ref,provider_payload=p_payload,completed_at=now(),updated_at=now() where id=payment.id;
    update public.transport_booking_seats set status='expired',updated_at=now() where booking_id=booking.id and status='held';
    get diagnostics released=row_count;
    update public.transport_trips set seats_available=least(seats_total,seats_available+released),status=case when status='full' then 'open' else status end where id=trip.id;
    update public.transport_bookings set status=case when status in ('held','payment_pending') then 'expired' else status end,
      payment_status='refund_pending',paid_at=coalesce(paid_at,now()),updated_at=now() where id=booking.id;
    perform public.queue_transport_refund(payment.id,'payment_after_cancellation_or_expiry');
    return booking.id;
  end if;
  return public.confirm_transport_payment_internal(p_reference,p_provider_ref,p_payload);
end $$;
revoke all on function public.settle_transport_payment(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.settle_transport_payment(text,text,jsonb) to service_role;
