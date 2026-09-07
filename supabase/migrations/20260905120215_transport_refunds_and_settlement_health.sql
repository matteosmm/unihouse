begin;

alter table public.ai_assistant_requests add column upstream_status integer,
  add column failure_code text;

-- Outgoing transfers are currently rejected by Bila. Service-role operations
-- may reopen collections only after the merchant's transfer access is restored.
create table public.transport_payment_health (
  id boolean primary key default true check (id),
  collections_enabled boolean not null default false,
  message text not null default 'Transport payments are temporarily paused while mobile money transfers are restored. Please try again later.',
  updated_at timestamptz not null default now()
);
insert into public.transport_payment_health (id) values (true);
alter table public.transport_payment_health enable row level security;
revoke all on public.transport_payment_health from public, anon, authenticated;
grant select on public.transport_payment_health to authenticated;
grant all on public.transport_payment_health to service_role;
create policy "Signed in users can read transport payment availability"
on public.transport_payment_health for select to authenticated using (true);

alter table public.transport_bookings add column cancellation_reason text;
revoke update (status) on public.transport_trips from authenticated;
alter table public.transport_bookings drop constraint transport_bookings_payment_status_check;
alter table public.transport_bookings add constraint transport_bookings_payment_status_check
  check (payment_status in ('unpaid','processing','paid','failed','refund_pending','refunded'));
alter table public.transport_payouts drop constraint transport_payouts_status_check;
alter table public.transport_payouts add constraint transport_payouts_status_check
  check (status in ('pending','processing','settled','failed','cancelled'));

create table public.transport_refunds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.transport_bookings(id) on delete restrict,
  payment_id uuid not null unique references public.transport_payments(id) on delete restrict,
  student_id uuid not null references public.users(id) on delete restrict,
  provider_id uuid not null references public.users(id) on delete restrict,
  amount_ngwee integer not null check (amount_ngwee > 0),
  reference text not null unique,
  msisdn text not null,
  operator text not null check (operator in ('airtel','mtn','zamtel')),
  reason text not null,
  status text not null default 'pending' check (status in ('pending','processing','settled','failed','manual_review')),
  provider_ref text,
  failure_reason text,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  settled_at timestamptz
);
create index transport_refunds_booking_idx on public.transport_refunds(booking_id);
create index transport_refunds_student_idx on public.transport_refunds(student_id);
create index transport_refunds_provider_idx on public.transport_refunds(provider_id);
create index transport_refunds_status_idx on public.transport_refunds(status,created_at);
alter table public.transport_refunds enable row level security;
revoke all on public.transport_refunds from public, anon, authenticated;
grant select (id,booking_id,payment_id,student_id,provider_id,amount_ngwee,reference,reason,status,failure_reason,created_at,updated_at,settled_at)
  on public.transport_refunds to authenticated;
grant all on public.transport_refunds to service_role;
create policy "Participants can read their refunds" on public.transport_refunds
  for select to authenticated using (student_id=(select auth.uid()) or provider_id=(select auth.uid()) or (select public.is_staff()));

create function public.queue_transport_refund(p_payment_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  payment public.transport_payments%rowtype;
  booking public.transport_bookings%rowtype;
  payout public.transport_payouts%rowtype;
  refund_id uuid;
begin
  select * into payment from public.transport_payments where id=p_payment_id;
  if payment.status is distinct from 'successful' then return null; end if;
  select * into booking from public.transport_bookings where id=payment.booking_id for update;
  select * into payout from public.transport_payouts where payment_id=payment.id for update;
  -- Processing/settled transfers require reconciliation or recovery from the
  -- provider. Never spend a second fare from the platform wallet automatically.
  insert into public.transport_refunds(booking_id,payment_id,student_id,provider_id,amount_ngwee,reference,msisdn,operator,reason,status,failure_reason)
  values(booking.id,payment.id,booking.student_id,(select provider_id from public.transport_trips where id=booking.trip_id),
    payment.amount_ngwee,'TR-'||replace(payment.id::text,'-',''),payment.msisdn,payment.network,p_reason,
    case when payout.status in ('processing','settled') then 'manual_review' else 'pending' end,
    case when payout.status in ('processing','settled') then 'Provider transfer must be reconciled or recovered before refunding.' end)
  on conflict(payment_id) do nothing returning id into refund_id;
  if refund_id is null then
    select id into refund_id from public.transport_refunds where payment_id=payment.id;
    return refund_id;
  end if;
  update public.transport_payouts set status='cancelled',failure_reason='Fare allocated to student refund',updated_at=now()
    where payment_id=payment.id and status in ('pending','failed');
  update public.transport_bookings set payment_status='refund_pending',updated_at=now()
    where id=booking.id and status in ('cancelled','expired','declined');
  insert into public.notifications(user_id,type,title,message,data) values(booking.student_id,'payment','Transport refund requested',
    'Your K'||to_char(payment.amount_ngwee/100.0,'FM999999990.00')||' refund is recorded. It is complete only when the money reaches your original mobile money wallet.',
    jsonb_build_object('module','transport','audience','student','booking_id',booking.id,'refund_id',refund_id));
  return refund_id;
end $$;
revoke all on function public.queue_transport_refund(uuid,text) from public,anon,authenticated;
grant execute on function public.queue_transport_refund(uuid,text) to service_role;

create or replace function public.cancel_transport_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  caller uuid := (select auth.uid());
  booking public.transport_bookings%rowtype;
  trip public.transport_trips%rowtype;
  released integer;
  reason text;
  payment record;
begin
  if caller is null then raise exception 'Authentication is required'; end if;
  select t.* into trip from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id where b.id=p_booking_id for update of t;
  select * into booking from public.transport_bookings where id=p_booking_id for update;
  if booking.id is null then raise exception 'Booking not found'; end if;
  if caller<>booking.student_id and caller<>trip.provider_id and not public.is_staff() then raise exception 'Not authorised'; end if;
  if booking.status='cancelled' then return; end if;
  if booking.boarded_at is not null or booking.status not in ('held','payment_pending','pending','confirmed') then raise exception 'This booking cannot be cancelled'; end if;
  reason := case when caller=trip.provider_id or public.is_staff() then 'provider_cancelled'
    when booking.payment_status<>'paid' then 'cancelled_before_payment'
    when trip.departure_at>=now()+interval '24 hours' then 'student_cancelled'
    else 'student_cancelled_late' end;
  update public.transport_booking_seats set status='cancelled',updated_at=now() where booking_id=booking.id and status in ('held','booked');
  get diagnostics released=row_count;
  update public.transport_bookings set status='cancelled',cancellation_reason=reason,updated_at=now() where id=booking.id;
  update public.transport_trips set seats_available=least(seats_total,seats_available+released),status=case when status='full' then 'open' else status end,updated_at=now() where id=trip.id and status<>'cancelled';
  if reason<>'student_cancelled_late' then
    for payment in select id from public.transport_payments where booking_id=booking.id and status='successful' loop
      perform public.queue_transport_refund(payment.id,reason);
    end loop;
  end if;
end $$;

create or replace function public.cancel_transport_trip(p_trip_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare trip public.transport_trips%rowtype; booking record;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;
  select * into trip from public.transport_trips where id=p_trip_id for update;
  if trip.id is null or (trip.provider_id<>(select auth.uid()) and not public.is_staff()) then raise exception 'Not authorised'; end if;
  if trip.status='cancelled' then return; end if;
  if trip.status in ('in_progress','completed') or exists(select 1 from public.transport_bookings where trip_id=trip.id and boarded_at is not null) then
    raise exception 'A trip with boarded passengers requires support review';
  end if;
  for booking in select id from public.transport_bookings where trip_id=trip.id and status in ('held','payment_pending','pending','confirmed') order by id loop
    perform public.cancel_transport_booking(booking.id);
  end loop;
  update public.transport_trips set status='cancelled',seats_available=seats_total,updated_at=now() where id=trip.id;
end $$;

-- Preserve the existing successful ticket/payout path, with a wrapper for late
-- collection events. All operations lock trip -> booking -> payment -> payout.
alter function public.settle_transport_payment(text,text,jsonb) rename to confirm_transport_payment_internal;
revoke all on function public.confirm_transport_payment_internal(text,text,jsonb) from public,anon,authenticated,service_role;
-- A collection confirmation is not evidence of a successful wallet transfer.
do $$ declare definition text; begin
  select pg_get_functiondef('public.confirm_transport_payment_internal(text,text,jsonb)'::regprocedure) into definition;
  definition := replace(definition,'Transport fare received','Passenger payment verified');
  definition := replace(definition,'Payment was verified and the full fare is being sent directly to your driver.',
    'Payment was verified. Your ticket is ready; the driver wallet transfer is tracked separately.');
  definition := replace(definition,'. The full fare is being sent to your mobile money account.',
    '. The full fare is owed to you. Check Wallet settlement for transfer confirmation.');
  execute definition;
end $$;
create function public.settle_transport_payment(p_reference text,p_provider_ref text default null,p_payload jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare payment public.transport_payments%rowtype; booking public.transport_bookings%rowtype; trip public.transport_trips%rowtype; released integer;
begin
  select * into payment from public.transport_payments where reference=p_reference;
  if payment.id is null then raise exception 'Transport payment not found'; end if;
  select t.* into trip from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id where b.id=payment.booking_id for update of t;
  select * into booking from public.transport_bookings where id=payment.booking_id for update;
  select * into payment from public.transport_payments where id=payment.id for update;
  if payment.status='successful' then return booking.id; end if;
  if booking.status in ('cancelled','expired','declined') or trip.status='cancelled'
    or (booking.status in ('held','payment_pending') and booking.hold_expires_at<=now()) then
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

create or replace function public.claim_transport_payout(p_booking_id uuid)
returns table(payout_id uuid,reference text,amount_ngwee integer,msisdn text,operator text,recipient_name text)
language plpgsql security definer set search_path='' as $$
declare payout public.transport_payouts%rowtype; booking public.transport_bookings%rowtype;
begin
  perform 1 from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id where b.id=p_booking_id for update of t;
  select * into booking from public.transport_bookings where id=p_booking_id for update;
  if booking.payment_status<>'paid' or (booking.status in ('cancelled','expired','declined') and booking.cancellation_reason is distinct from 'student_cancelled_late')
    or exists(select 1 from public.transport_refunds where booking_id=p_booking_id) then return; end if;
  select * into payout from public.transport_payouts where booking_id=p_booking_id and status in ('pending','failed') for update skip locked;
  if payout.id is null then return; end if;
  update public.transport_payouts set status='processing',failure_reason=null,updated_at=now() where id=payout.id;
  return query select payout.id,payout.reference,payout.amount_ngwee,payout.msisdn,payout.operator,payout.recipient_name;
end $$;

create function public.claim_transport_refund(p_refund_id uuid)
returns setof public.transport_refunds language plpgsql security definer set search_path='' as $$
begin
  return query update public.transport_refunds set status='processing',updated_at=now()
    where id in (select id from public.transport_refunds where id=p_refund_id and status='pending' for update skip locked) returning *;
end $$;
revoke all on function public.claim_transport_refund(uuid) from public,anon,authenticated;
grant execute on function public.claim_transport_refund(uuid) to service_role;

create function public.settle_transport_refund(p_reference text,p_provider_ref text default null,p_success boolean default true,p_reason text default null,p_payload jsonb default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare refund public.transport_refunds%rowtype;
begin
  select * into refund from public.transport_refunds where reference=p_reference for update;
  if refund.id is null then raise exception 'Unknown refund reference'; end if;
  if refund.status='settled' then return refund.id; end if;
  if refund.status not in ('processing','failed') then raise exception 'Refund has not been submitted'; end if;
  update public.transport_refunds set status=case when p_success then 'settled' else 'failed' end,
    provider_ref=coalesce(p_provider_ref,provider_ref),provider_payload=p_payload,failure_reason=p_reason,
    settled_at=case when p_success then now() end,updated_at=now() where id=refund.id;
  if p_success then
    update public.transport_bookings set payment_status='refunded',updated_at=now() where id=refund.booking_id
      and status in ('cancelled','expired','declined')
      and not exists(select 1 from public.transport_refunds where booking_id=refund.booking_id and status<>'settled');
    insert into public.notifications(user_id,type,title,message,data) values(refund.student_id,'payment','Transport refund sent',
      'K'||to_char(refund.amount_ngwee/100.0,'FM999999990.00')||' has been returned to your original mobile money wallet.',
      jsonb_build_object('module','transport','audience','student','booking_id',refund.booking_id,'refund_id',refund.id));
  end if;
  return refund.id;
end $$;
revoke all on function public.settle_transport_refund(text,text,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.settle_transport_refund(text,text,boolean,text,jsonb) to service_role;

create or replace function public.confirm_transport_boarding(p_booking_id uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare booking public.transport_bookings%rowtype; trip public.transport_trips%rowtype; confirmed timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;
  select t.* into trip from public.transport_trips t join public.transport_bookings b on b.trip_id=t.id where b.id=p_booking_id for update of t;
  select * into booking from public.transport_bookings where id=p_booking_id for update;
  if booking.id is null or booking.status<>'confirmed' or booking.payment_status<>'paid' or trip.status='cancelled'
    or (trip.provider_id<>(select auth.uid()) and not public.is_staff()) then raise exception 'Paid ticket not found on this provider manifest'; end if;
  if booking.boarded_at is not null then return booking.boarded_at; end if;
  update public.transport_bookings set boarded_at=now(),boarded_by=(select auth.uid()),updated_at=now() where id=booking.id returning boarded_at into confirmed;
  insert into public.notifications(user_id,type,title,message,data) values(booking.student_id,'booking','Boarding confirmed','The transport provider confirmed your boarding.',
    jsonb_build_object('module','transport','audience','student','booking_id',booking.id));
  return confirmed;
end $$;

-- Preserve historical cancellations as review cases: their actor/cutoff wasn't
-- recorded. Do not infer permission to transfer historic customer money.
do $$ declare payment record; begin
  for payment in select p.id from public.transport_payments p join public.transport_bookings b on b.id=p.booking_id
    where p.status='successful' and b.status in ('cancelled','expired','declined') loop
    perform public.queue_transport_refund(payment.id,'legacy_cancellation_review');
    update public.transport_refunds set status='manual_review',failure_reason='Historical cancellation requires support to confirm eligibility.' where payment_id=payment.id;
  end loop;
end $$;

commit;
