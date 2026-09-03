drop policy if exists "Providers can view their transport payouts" on public.transport_payouts;
drop policy if exists "Staff can view transport payouts" on public.transport_payouts;

create policy "Providers and staff can view transport payouts"
on public.transport_payouts for select to authenticated
using (
  provider_id = (select auth.uid())
  or exists (
    select 1
    from public.users staff
    where staff.id = (select auth.uid())
      and staff.role in ('admin', 'minister')
  )
);
