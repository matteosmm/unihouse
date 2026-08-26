-- Supabase Advisor remediation applied to the hosted UniHouse project.

-- Make public views evaluate access using the querying role so underlying RLS
-- policies remain effective.
alter view public.off_campus_minister_stats set (security_invoker = true);
alter view public.video_bucket_usage set (security_invoker = true);
alter view public.video_storage_summary set (security_invoker = true);
alter view public.listings_public set (security_invoker = true);

-- Preserve staff access required by the minister statistics view.
drop policy if exists "Staff can view all complaints"
  on public.student_complaints;

create policy "Staff can view all complaints"
on public.student_complaints
for select
to authenticated
using ((select public.is_staff()));

-- Remove byte-for-byte duplicate, non-constraint indexes. The retained copy
-- has either the clearer name or the stronger observed usage.
drop index if exists public.agent_verif_status_idx;
drop index if exists public.idx_call_logs_caller_id;
drop index if exists public.idx_call_logs_chat_id;
drop index if exists public.idx_call_logs_receiver_id;
drop index if exists public.idx_call_sessions_caller;
drop index if exists public.idx_call_sessions_receiver_id;
drop index if exists public.idx_listings_coordinates;
drop index if exists public.idx_notifications_created;
drop index if exists public.idx_notifications_user;
drop index if exists public.idx_push_logs_created;
drop index if exists public.idx_push_logs_user;
drop index if exists public.idx_push_logs_user_id;
drop index if exists public.idx_user_push_tokens_user;

-- Pin lookup paths on project-owned public functions. The client roles cannot
-- create objects in public, and extension functions remain resolvable.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    left join pg_depend d
      on d.classid = 'pg_proc'::regclass
     and d.objid = p.oid
     and d.deptype = 'e'
    where n.nspname = 'public'
      and p.prokind = 'f'
      and d.objid is null
      and (
        p.proconfig is null
        or not exists (
          select 1
          from unnest(p.proconfig) setting
          where setting like 'search_path=%'
        )
      )
  loop
    execute format(
      'alter function %s set search_path to public, extensions',
      fn.signature
    );
  end loop;
end
$$;

-- Trigger functions are invoked by triggers, not through PostgREST RPC.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    left join pg_depend d
      on d.classid = 'pg_proc'::regclass
     and d.objid = p.oid
     and d.deptype = 'e'
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.prorettype = 'trigger'::regtype
      and p.prosecdef
      and d.objid is null
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      fn.signature
    );
  end loop;
end
$$;

-- Evaluate auth identity helpers once per statement instead of once per row.
-- Policy commands, roles, and Boolean access expressions are preserved.
do $$
declare
  policy_row record;
  new_qual text;
  new_check text;
begin
  for policy_row in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (
        (
          coalesce(qual, '') ~ 'auth\.(uid|role)\(\)'
          and coalesce(qual, '') !~* 'select[[:space:]]+auth\.(uid|role)\(\)'
        )
        or
        (
          coalesce(with_check, '') ~ 'auth\.(uid|role)\(\)'
          and coalesce(with_check, '') !~* 'select[[:space:]]+auth\.(uid|role)\(\)'
        )
      )
  loop
    new_qual := policy_row.qual;
    new_check := policy_row.with_check;

    if new_qual is not null
       and new_qual ~ 'auth\.(uid|role)\(\)'
       and new_qual !~* 'select[[:space:]]+auth\.(uid|role)\(\)'
    then
      new_qual := replace(new_qual, 'auth.uid()', '(select auth.uid())');
      new_qual := replace(new_qual, 'auth.role()', '(select auth.role())');
    end if;

    if new_check is not null
       and new_check ~ 'auth\.(uid|role)\(\)'
       and new_check !~* 'select[[:space:]]+auth\.(uid|role)\(\)'
    then
      new_check := replace(new_check, 'auth.uid()', '(select auth.uid())');
      new_check := replace(new_check, 'auth.role()', '(select auth.role())');
    end if;

    execute format(
      'alter policy %I on %I.%I%s%s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      case when new_qual is null then '' else format(' using (%s)', new_qual) end,
      case when new_check is null then '' else format(' with check (%s)', new_check) end
    );
  end loop;
end
$$;

-- Known Supabase-managed exceptions:
-- * spatial_ref_sys RLS and the postgis/pg_net/pg_trgm extension placement are
--   owned by the reserved supabase_admin role and cannot be changed here.
-- * leaked-password protection must be enabled in Authentication > Attack
--   Protection in the Supabase dashboard (and may require a paid plan).
