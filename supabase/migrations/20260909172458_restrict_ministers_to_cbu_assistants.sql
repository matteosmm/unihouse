-- Ministers are CBU union leaders, not secondary administrators.
-- Keep the broad staff helper for legacy policies, but make it Admin-only.
-- Minister access is granted explicitly and only for CBU BH Assistances.

create or replace function public.is_cbu_university(p_value text)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select regexp_replace(lower(trim(coalesce(p_value, ''))), '[^a-z0-9]+', '', 'g')
         in ('cbu', 'copperbeltuniversity', 'thecopperbeltuniversity');
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users u
    where u.id = (select auth.uid())
      and u.role = 'admin'
  );
$$;

create or replace function public.is_cbu_minister()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users u
    where u.id = (select auth.uid())
      and u.role = 'minister'
      and public.is_cbu_university(u.university)
  );
$$;

create or replace function public.minister_can_manage_agent(p_agent_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_cbu_minister()
     and exists (
       select 1
       from public.users a
       where a.id = p_agent_id
         and a.role = 'agent'
         and public.is_cbu_university(a.university)
     );
$$;

revoke all on function public.is_cbu_university(text) from public;
revoke all on function public.is_staff() from public;
revoke all on function public.is_cbu_minister() from public;
revoke all on function public.minister_can_manage_agent(uuid) from public;
grant execute on function public.is_cbu_university(text) to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_cbu_minister() to authenticated;
grant execute on function public.minister_can_manage_agent(uuid) to authenticated;

-- CBU Ministers can maintain CBU Assistance accounts, but cannot touch any
-- other role or university. Admins retain full access.
drop policy if exists "Staff update any user" on public.users;
create policy "Admins or CBU ministers update allowed users"
on public.users
for update
to authenticated
using (
  (select public.is_staff())
  or (
    (select public.is_cbu_minister())
    and role = 'agent'
    and public.is_cbu_university(university)
  )
)
with check (
  (select public.is_staff())
  or (
    (select public.is_cbu_minister())
    and role = 'agent'
    and public.is_cbu_university(university)
  )
);

-- Verification requests follow the target Assistance's university.
drop policy if exists "Staff insert agent verification requests" on public.agent_verification_requests;
create policy "Owners admins or CBU ministers insert verification requests"
on public.agent_verification_requests
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  or (select public.is_staff())
  or public.minister_can_manage_agent(user_id)
);

drop policy if exists "Users can view own agent verification request" on public.agent_verification_requests;
create policy "Owners admins or CBU ministers view verification requests"
on public.agent_verification_requests
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_staff())
  or public.minister_can_manage_agent(user_id)
);

drop policy if exists "Staff can update agent verification requests" on public.agent_verification_requests;
drop policy if exists "Staff manage agent verification requests" on public.agent_verification_requests;
create policy "Admins or CBU ministers update verification requests"
on public.agent_verification_requests
for update
to authenticated
using (
  (select public.is_staff())
  or public.minister_can_manage_agent(user_id)
)
with check (
  (select public.is_staff())
  or public.minister_can_manage_agent(user_id)
);

-- Oversight is read-only for the Assistance's property and ad uploads.
drop policy if exists "CBU ministers view CBU Assistance listings" on public.listings;
create policy "CBU ministers view CBU Assistance listings"
on public.listings
for select
to authenticated
using (public.minister_can_manage_agent(owner_id));

drop policy if exists "CBU ministers view CBU Assistance uploads" on public.home_ads;
create policy "CBU ministers view CBU Assistance uploads"
on public.home_ads
for select
to authenticated
using (public.minister_can_manage_agent(user_id));

-- Complaints remain available to students and Admins. A CBU Minister can view,
-- reply to and update only complaints raised by CBU students.
drop policy if exists "View own or staff complaints" on public.complaints;
create policy "View own admin or CBU minister complaints"
on public.complaints
for select
to authenticated
using (
  student_id = (select auth.uid())
  or (select public.is_staff())
  or (
    (select public.is_cbu_minister())
    and exists (
      select 1 from public.users student
      where student.id = complaints.student_id
        and public.is_cbu_university(student.university)
    )
  )
);

drop policy if exists "Update own or staff complaints" on public.complaints;
create policy "Update own admin or CBU minister complaints"
on public.complaints
for update
to authenticated
using (
  student_id = (select auth.uid())
  or (select public.is_staff())
  or (
    (select public.is_cbu_minister())
    and exists (
      select 1 from public.users student
      where student.id = complaints.student_id
        and public.is_cbu_university(student.university)
    )
  )
)
with check (
  student_id = (select auth.uid())
  or (select public.is_staff())
  or (
    (select public.is_cbu_minister())
    and exists (
      select 1 from public.users student
      where student.id = complaints.student_id
        and public.is_cbu_university(student.university)
    )
  )
);

drop policy if exists "View responses on visible complaints" on public.complaint_responses;
create policy "View responses on scoped complaints"
on public.complaint_responses
for select
to authenticated
using (
  (select public.is_staff())
  or exists (
    select 1 from public.complaints c
    where c.id = complaint_responses.complaint_id
      and (
        c.student_id = (select auth.uid())
        or (
          (select public.is_cbu_minister())
          and exists (
            select 1 from public.users student
            where student.id = c.student_id
              and public.is_cbu_university(student.university)
          )
        )
      )
  )
);

drop policy if exists "Insert responses on visible complaints" on public.complaint_responses;
create policy "Insert responses on scoped complaints"
on public.complaint_responses
for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and (
    (select public.is_staff())
    or exists (
      select 1 from public.complaints c
      where c.id = complaint_responses.complaint_id
        and (
          c.student_id = (select auth.uid())
          or (
            (select public.is_cbu_minister())
            and exists (
              select 1 from public.users student
              where student.id = c.student_id
                and public.is_cbu_university(student.university)
            )
          )
        )
    )
  )
);

-- Remove explicit policies that previously treated a Minister as an Admin.
drop policy if exists "campuses_staff_write" on public.campuses;
create policy "campuses_admin_write"
on public.campuses for all to authenticated
using ((select public.is_staff()))
with check ((select public.is_staff()));

drop policy if exists "listing_archive_staff_read" on public.listing_archive;
create policy "listing_archive_admin_read"
on public.listing_archive for select to authenticated
using ((select public.is_staff()));

drop policy if exists "Users can delete own marketplace items" on public.marketplace_items;
create policy "Sellers or admins delete marketplace items"
on public.marketplace_items for delete to authenticated
using (seller_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "Users can update own marketplace items" on public.marketplace_items;
create policy "Sellers or admins update marketplace items"
on public.marketplace_items for update to authenticated
using (seller_id = (select auth.uid()) or (select public.is_staff()))
with check (seller_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "read own payments" on public.marketplace_subscription_payments;
create policy "read own marketplace payments or admin"
on public.marketplace_subscription_payments for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "read own subscription" on public.marketplace_subscriptions;
create policy "read own marketplace subscription or admin"
on public.marketplace_subscriptions for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "Providers and staff can view transport payouts" on public.transport_payouts;
create policy "Providers and admins can view transport payouts"
on public.transport_payouts for select to authenticated
using (provider_id = (select auth.uid()) or (select public.is_staff()));

-- Preserve Admin access and student/Assistance ownership. A CBU Minister may
-- see only successful reservation payments assigned to a CBU Assistance.
create or replace function public.get_payment_receipt(p_reference text)
returns table (
  kind text,
  reference text,
  provider_ref text,
  status text,
  paid_at timestamptz,
  amount_ngwee integer,
  currency text,
  msisdn text,
  network text,
  payer_id uuid,
  payer_name text,
  payer_email text,
  payer_phone text,
  description text,
  listing_id uuid,
  listing_title text,
  listing_location text,
  reporting_date date,
  agent_id uuid,
  agent_name text,
  agent_ngwee integer,
  platform_ngwee integer,
  period_end timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_is_admin boolean := public.is_staff();
  v_is_cbu_minister boolean := public.is_cbu_minister();
begin
  if v_caller is null then
    raise exception 'Not signed in';
  end if;

  if p_reference like 'UH-%' then
    return query
    select
      'reservation'::text,
      rp.reference,
      rp.provider_ref,
      rp.status,
      coalesce(rp.completed_at, rp.created_at),
      rp.amount_ngwee,
      rp.currency,
      rp.msisdn,
      rp.network,
      s.id, s.full_name, s.email, s.phone,
      case when rp.kind = 'balance'
        then 'Boarding house Assistance payment'::text
        else 'Boarding house reservation fee'::text
      end,
      l.id, l.title, coalesce(l.pinned_address, l.location),
      r.reporting_date,
      a.id, a.full_name,
      led_agent.amount_ngwee,
      led_plat.amount_ngwee,
      null::timestamptz
    from public.reservation_payments rp
    join public.reservations r on r.id = rp.reservation_id
    join public.users s on s.id = r.student_id
    left join public.users a on a.id = r.agent_id
    left join public.listings l on l.id = r.listing_id
    left join public.reservation_ledger led_agent
      on led_agent.payment_id = rp.id and led_agent.beneficiary = 'agent'
    left join public.reservation_ledger led_plat
      on led_plat.payment_id = rp.id and led_plat.beneficiary = 'platform'
    where rp.reference = p_reference
      and (
        v_is_admin
        or r.student_id = v_caller
        or r.agent_id = v_caller
        or (v_is_cbu_minister and public.is_cbu_university(a.university))
      );
    return;
  end if;

  if p_reference like 'MS-%' then
    return query
    select
      'marketplace'::text,
      mp.reference,
      mp.provider_ref,
      mp.status,
      coalesce(mp.completed_at, mp.created_at),
      mp.amount_ngwee,
      mp.currency,
      mp.msisdn,
      mp.network,
      u.id, u.full_name, u.email, u.phone,
      'Marketplace selling access'::text,
      null::uuid, null::text, null::text,
      null::date,
      null::uuid, null::text,
      null::integer, mp.amount_ngwee,
      ms.current_period_end
    from public.marketplace_subscription_payments mp
    join public.users u on u.id = mp.user_id
    left join public.marketplace_subscriptions ms on ms.user_id = mp.user_id
    where mp.reference = p_reference
      and (v_is_admin or mp.user_id = v_caller);
    return;
  end if;
end;
$$;

create or replace function public.list_my_receipts(p_limit integer default 50)
returns table (
  kind text,
  reference text,
  paid_at timestamptz,
  amount_ngwee integer,
  description text,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_is_admin boolean := public.is_staff();
  v_is_cbu_minister boolean := public.is_cbu_minister();
begin
  if v_caller is null then
    raise exception 'Not signed in';
  end if;

  return query
  (
    select
      'reservation'::text,
      rp.reference,
      coalesce(rp.completed_at, rp.created_at),
      rp.amount_ngwee,
      case when rp.kind = 'balance'
        then coalesce(a.full_name, 'BH Assistance') || ' payment'
        else coalesce(l.title, 'Boarding house reservation')
      end,
      rp.status
    from public.reservation_payments rp
    join public.reservations r on r.id = rp.reservation_id
    left join public.users a on a.id = r.agent_id
    left join public.listings l on l.id = r.listing_id
    where rp.status = 'successful'
      and (
        v_is_admin
        or r.student_id = v_caller
        or r.agent_id = v_caller
        or (v_is_cbu_minister and public.is_cbu_university(a.university))
      )
    union all
    select
      'marketplace'::text,
      mp.reference,
      coalesce(mp.completed_at, mp.created_at),
      mp.amount_ngwee,
      'Marketplace selling access'::text,
      mp.status
    from public.marketplace_subscription_payments mp
    where mp.status = 'successful'
      and (v_is_admin or mp.user_id = v_caller)
  )
  order by 3 desc
  limit least(greatest(p_limit, 1), 200);
end;
$$;

revoke all on function public.get_payment_receipt(text) from public;
revoke all on function public.list_my_receipts(integer) from public;
grant execute on function public.get_payment_receipt(text) to authenticated;
grant execute on function public.list_my_receipts(integer) to authenticated;

-- Existing privileged functions must not remain a back door to removed pages.
create or replace function public.get_agents_for_minister()
returns table (
  agent_id uuid,
  agent_name text,
  agent_email text,
  agent_phone text,
  registration_year integer,
  expires_at timestamptz,
  is_active boolean,
  days_until_expiry integer,
  total_listings bigint,
  avg_listing_price numeric,
  total_bookings bigint,
  campus text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not ((select public.is_staff()) or (select public.is_cbu_minister())) then
    raise exception 'Not authorised';
  end if;

  return query
  select
    u.id,
    u.full_name,
    u.email,
    u.phone,
    u.agent_registration_year,
    u.agent_registration_expires_at,
    coalesce(u.agent_is_active, u.is_active),
    extract(day from (u.agent_registration_expires_at - current_date))::integer,
    count(distinct l.id),
    round(avg(l.price_per_month), 2),
    count(distinct b.id),
    u.campus
  from public.users u
  left join public.listings l on l.owner_id = u.id
  left join public.bookings b on b.listing_id = l.id
  where u.role = 'agent'
    and ((select public.is_staff()) or public.is_cbu_university(u.university))
  group by u.id
  order by coalesce(u.agent_is_active, u.is_active) desc,
           u.agent_registration_expires_at asc nulls last;
end;
$$;

revoke all on function public.get_agents_for_minister() from public;
grant execute on function public.get_agents_for_minister() to authenticated;

create or replace function public.staff_open_agent_chat(p_agent_id uuid, p_listing_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid := (select auth.uid());
  v_chat uuid;
begin
  if not (
    (select public.is_staff())
    or public.minister_can_manage_agent(p_agent_id)
  ) then
    raise exception 'Not authorised';
  end if;

  select c.id into v_chat
  from public.chats c
  where c.listing_id = p_listing_id
    and c.buyer_id = v_staff
    and c.seller_id = p_agent_id
  limit 1;

  if v_chat is null then
    insert into public.chats (listing_id, buyer_id, seller_id)
    values (p_listing_id, v_staff, p_agent_id)
    returning id into v_chat;
  end if;

  return v_chat;
end;
$$;

revoke all on function public.staff_open_agent_chat(uuid, uuid) from public;
grant execute on function public.staff_open_agent_chat(uuid, uuid) to authenticated;

-- These functions now belong to the Admin portal only.
create or replace function public.check_listing_pin(
  p_lat double precision,
  p_lng double precision,
  p_exclude_id uuid default null
)
returns table (allowed boolean, distance_metres double precision, min_metres double precision)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_role text;
  v_radius double precision := public.listing_pin_min_metres();
  v_distance double precision;
begin
  if v_caller is null then raise exception 'Not signed in'; end if;
  select u.role into v_role from public.users u where u.id = v_caller;
  if v_role is null or v_role not in ('agent', 'admin') then
    raise exception 'Not authorised';
  end if;
  v_distance := public.nearest_conflicting_pin_metres(p_lat, p_lng, v_caller, p_exclude_id);
  return query select
    (v_distance is null or v_distance >= v_radius),
    v_distance,
    v_radius;
end;
$$;

create or replace function public.list_unanswered_paid_reservations()
returns table (
  reservation_id uuid,
  listing_id uuid,
  listing_title text,
  paid_at timestamptz,
  hours_waiting numeric,
  student_id uuid,
  student_name text,
  student_phone text,
  agent_id uuid,
  agent_name text,
  agent_phone text,
  escalated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Admin only';
  end if;

  return query
  select
    r.id,
    r.listing_id,
    coalesce(l.title, 'Listing'),
    r.paid_at,
    round(extract(epoch from (now() - r.paid_at)) / 3600.0, 1),
    s.id, s.full_name, s.phone,
    a.id, a.full_name, a.phone,
    r.escalated_at
  from public.reservations r
  join public.users s on s.id = r.student_id
  left join public.users a on a.id = r.agent_id
  left join public.listings l on l.id = r.listing_id
  where r.status = 'paid'
    and r.paid_at is not null
    and r.paid_at < now() - public.agent_response_window()
    and r.checked_in_at is null
    and not public.agent_has_replied(r.id)
  order by r.paid_at asc;
end;
$$;

revoke all on function public.list_unanswered_paid_reservations() from public;
grant execute on function public.list_unanswered_paid_reservations() to authenticated;

-- A Minister may change operational Assistance fields through the approved UI,
-- but cannot promote roles, change university scope, or grant marketplace power.
create or replace function public.protect_privileged_user_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_role text;
  v_new jsonb;
  v_old jsonb;
  col text;
  protected text[];
begin
  if v_caller is null then return new; end if;
  select u.role into v_role from public.users u where u.id = v_caller;
  if v_role = 'admin' then return new; end if;

  if v_role = 'minister' then
    protected := array[
      'role', 'email', 'university', 'campus',
      'can_upload_marketplace', 'marketplace_permission_requested',
      'is_verified', 'verification_status'
    ];
  else
    protected := array[
      'role', 'email', 'can_upload_marketplace',
      'marketplace_permission_requested', 'agent_subscription_status',
      'agent_subscription_plan', 'agent_trial_ends_at',
      'agent_subscription_renew_at', 'is_active', 'is_verified',
      'verification_status'
    ];
  end if;

  v_new := to_jsonb(new);
  v_old := to_jsonb(old);
  foreach col in array protected loop
    if v_new ? col and (v_new -> col) is distinct from (v_old -> col) then
      v_new := jsonb_set(v_new, array[col], v_old -> col);
    end if;
  end loop;
  new := jsonb_populate_record(new, v_new);
  return new;
end;
$$;

-- Only Admins receive global verification alerts. CBU Ministers receive them
-- solely for CBU BH Assistance requests.
create or replace function public.notify_staff_of_agent_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_university text;
begin
  if new.status is distinct from 'pending' then return new; end if;

  select coalesce(u.full_name, u.email, 'A new BH Assistance'),
         coalesce(u.university, 'their campus')
  into v_name, v_university
  from public.users u
  where u.id = new.user_id;

  insert into public.notifications (user_id, type, title, message, data, read, created_at)
  select
    recipient.id,
    'agent_verification',
    'New BH Assistance Verification Request',
    coalesce(v_name, 'A new BH Assistance') || ' from ' || coalesce(v_university, 'their campus') ||
      ' is waiting to be verified.',
    jsonb_build_object(
      'user_id', new.user_id,
      'request_id', new.id,
      'role', 'agent',
      'university', v_university,
      'screen', 'ManageAgentVerifications'
    ),
    false,
    now()
  from public.users recipient
  where recipient.role = 'admin'
     or (
       recipient.role = 'minister'
       and public.is_cbu_university(recipient.university)
       and public.is_cbu_university(v_university)
     );

  return new;
exception when others then
  raise warning 'Verification notification skipped for %: %', new.id, sqlerrm;
  return new;
end;
$$;

create or replace function public.admin_restore_archived_listing(
  p_archive_id uuid,
  p_owner_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archive public.listing_archive%rowtype;
  v_snapshot jsonb;
  v_owner uuid;
  v_new_id uuid;
begin
  if not (select public.is_staff()) then
    raise exception 'Admin only';
  end if;

  select * into v_archive from public.listing_archive where id = p_archive_id;
  if not found then raise exception 'That archived listing no longer exists'; end if;
  v_snapshot := v_archive.snapshot;
  v_owner := coalesce(
    (select id from public.users where id = p_owner_id),
    (select id from public.users where id = v_archive.owner_id),
    (select auth.uid())
  );
  v_new_id := gen_random_uuid();

  insert into public.listings (
    id, title, description, price, location, type, bedrooms, bathrooms,
    total_rooms, available_rooms, amenities, phone_numbers, images, available,
    occupancy_status, owner_id, university_proximity, landlord_phone,
    latitude, longitude, pinned_address
  ) values (
    v_new_id,
    v_snapshot ->> 'title',
    v_snapshot ->> 'description',
    nullif(v_snapshot ->> 'price', '')::numeric,
    v_snapshot ->> 'location',
    v_snapshot ->> 'type',
    coalesce(nullif(v_snapshot ->> 'bedrooms', '')::integer, 0),
    coalesce(nullif(v_snapshot ->> 'bathrooms', '')::integer, 0),
    nullif(v_snapshot ->> 'total_rooms', '')::integer,
    nullif(v_snapshot ->> 'available_rooms', '')::integer,
    coalesce(array(select jsonb_array_elements_text(v_snapshot -> 'amenities')), array[]::text[]),
    coalesce(array(select jsonb_array_elements_text(v_snapshot -> 'phone_numbers')), array[]::text[]),
    coalesce(array(select jsonb_array_elements_text(v_snapshot -> 'images')), array[]::text[]),
    true,
    'available',
    v_owner,
    v_snapshot ->> 'university_proximity',
    v_snapshot ->> 'landlord_phone',
    nullif(v_snapshot ->> 'latitude', '')::double precision,
    nullif(v_snapshot ->> 'longitude', '')::double precision,
    v_snapshot ->> 'pinned_address'
  );

  update public.listing_archive
  set restored_at = now(), restored_by = (select auth.uid()), restored_listing_id = v_new_id
  where id = p_archive_id;
  return v_new_id;
end;
$$;

revoke all on function public.admin_restore_archived_listing(uuid, uuid) from public;
grant execute on function public.admin_restore_archived_listing(uuid, uuid) to authenticated;
