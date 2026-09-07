-- Run in a transaction after the refund migration; every fixture is rolled back.
begin;
do $$
<<test>>
declare
  template public.transport_trips%rowtype;
  trip public.transport_trips%rowtype;
  student uuid;
  booking_id uuid;
  payment_id uuid;
  refund_id uuid;
  refund_reference text;
  scenario text;
  rejected boolean;
  result_count integer;
begin
  select t.* into template from public.transport_trips t join public.transport_providers p on p.user_id=t.provider_id
    where p.status='verified' and p.payout_verified_at is not null limit 1;
  select id into student from public.users where role='student' and id<>template.provider_id limit 1;
  if template.id is null or student is null then raise exception 'A verified provider and student fixture are required'; end if;

  foreach scenario in array array['provider','early_student','late_student','late_collection','settled_payout','unauthorized','boarded'] loop
    trip:=template;
    trip.id:=gen_random_uuid(); trip.departure_at:=now()+interval '3 days'; trip.arrival_at:=now()+interval '4 days';
    trip.status:='open'; trip.seats_available:=trip.seats_total-1;
    if scenario='late_student' then trip.departure_at:=now()+interval '2 hours'; end if;
    insert into public.transport_trips select (trip).*;
    insert into public.transport_bookings(trip_id,student_id,passenger_name,student_number,seats_requested,status,payment_status,amount_ngwee,hold_expires_at,boarded_at)
    values(trip.id,student,'Refund test','TEST',1,
      case when scenario='late_collection' then 'payment_pending' else 'confirmed' end,
      case when scenario='late_collection' then 'processing' else 'paid' end,100,now()+interval '10 minutes',
      case when scenario='boarded' then now() end) returning id into booking_id;
    insert into public.transport_booking_seats(booking_id,trip_id,seat_number,status) values(booking_id,trip.id,1,'booked');
    insert into public.transport_payments(booking_id,student_id,reference,amount_ngwee,network,msisdn,status)
    values(booking_id,student,'TEST-'||booking_id,100,'mtn','260960000000',case when scenario='late_collection' then 'pending' else 'successful' end) returning id into payment_id;
    if scenario<>'late_collection' then
      insert into public.transport_payouts(booking_id,payment_id,provider_id,amount_ngwee,reference,msisdn,operator,status)
      values(booking_id,payment_id,trip.provider_id,100,'TEST-PAYOUT-'||booking_id,'260960000001','mtn',case when scenario='settled_payout' then 'settled' else 'pending' end);
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',
      case when scenario='unauthorized' then gen_random_uuid()
        when scenario in ('early_student','late_student') then student else trip.provider_id end,'role','authenticated')::text,true);
    if scenario in ('unauthorized','boarded') then
      rejected:=false;
      begin perform public.cancel_transport_booking(booking_id); exception when others then rejected:=true; end;
      if not rejected then raise exception '% cancellation was allowed',scenario; end if;
      continue;
    end if;
    if scenario='provider' then perform public.cancel_transport_trip(trip.id);
    else perform public.cancel_transport_booking(booking_id); end if;
    perform public.cancel_transport_booking(booking_id);
    if scenario='late_collection' then
      perform public.settle_transport_payment('TEST-'||booking_id,null,'{}');
      perform public.settle_transport_payment('TEST-'||booking_id,null,'{}');
    end if;
    select count(*) into result_count from public.transport_refunds r where r.payment_id=test.payment_id;
    if scenario='late_student' then
      if result_count<>0 then raise exception 'Late student cancellation unexpectedly refunded'; end if;
      continue;
    end if;
    if result_count<>1 then raise exception '% must create exactly one refund, got %',scenario,result_count; end if;
    if exists(select 1 from public.claim_transport_payout(booking_id)) then raise exception 'Cancelled fare can still pay the driver'; end if;
    select r.id,r.reference into refund_id,refund_reference from public.transport_refunds r where r.payment_id=test.payment_id;
    if scenario='settled_payout' then
      if not exists(select 1 from public.transport_refunds r where r.id=test.refund_id and r.status='manual_review') then raise exception 'Settled provider transfer must require review'; end if;
      if exists(select 1 from public.claim_transport_refund(refund_id)) then raise exception 'Manual review refund was claimed'; end if;
      continue;
    end if;
    if not exists(select 1 from public.claim_transport_refund(refund_id)) then raise exception 'Refund was not claimable'; end if;
    if exists(select 1 from public.claim_transport_refund(refund_id)) then raise exception 'Refund was claimed twice'; end if;
    perform public.settle_transport_refund(refund_reference,null,true,null,'{}');
    perform public.settle_transport_refund(refund_reference,null,false,'late failure','{}');
    if not exists(select 1 from public.transport_bookings b where b.id=test.booking_id and b.payment_status='refunded') then raise exception 'Refund was not reflected on booking'; end if;
  end loop;
  if has_function_privilege('anon','public.cancel_transport_booking(uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.claim_transport_refund(uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.settle_transport_refund(text,text,boolean,text,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.confirm_transport_payment_internal(text,text,jsonb)','EXECUTE')
    or has_column_privilege('authenticated','public.transport_trips','status','UPDATE') then raise exception 'Unsafe function or status privileges'; end if;
end $$;
select 'PASS: cancellation, cutoff, late collections, duplicate claims, settlement idempotency, authorization and review safeguards' as result;
rollback;
