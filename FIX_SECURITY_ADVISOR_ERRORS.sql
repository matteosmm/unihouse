-- Security Advisor remediation applied to the hosted UniHouse project.
--
-- These views previously executed with the view owner's privileges and could
-- bypass RLS on their underlying tables. PostgreSQL 15+ supports invoker-mode
-- views, which evaluate access using the querying user's role instead.

begin;

alter view public.off_campus_minister_stats
  set (security_invoker = true);

alter view public.video_bucket_usage
  set (security_invoker = true);

alter view public.video_storage_summary
  set (security_invoker = true);

alter view public.listings_public
  set (security_invoker = true);

-- Preserve the intended minister/admin statistics after the view begins
-- respecting the underlying student_complaints RLS policies.
drop policy if exists "Staff can view all complaints"
  on public.student_complaints;

create policy "Staff can view all complaints"
on public.student_complaints
for select
to authenticated
using ((select public.is_staff()));

commit;

-- The remaining ERROR for public.spatial_ref_sys cannot be remediated from a
-- project-owner SQL session. It is a PostGIS-managed table owned by the
-- reserved supabase_admin role. Do not drop/reinstall PostGIS in production to
-- clear that warning; Supabase must fix the extension ownership/linter issue.
