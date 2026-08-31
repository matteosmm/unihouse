-- Keep a minimal, private audit trail so authenticated users cannot exhaust
-- the Gemini free tier. Message contents are deliberately never stored.
create table if not exists public.ai_assistant_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model text not null,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed', 'blocked')),
  created_at timestamptz not null default now()
);

create index if not exists ai_assistant_requests_user_created_idx
  on public.ai_assistant_requests (user_id, created_at desc);

alter table public.ai_assistant_requests enable row level security;

-- The service-role client inside the Edge Function is the only intended
-- reader/writer. App clients do not need direct access to this table.
revoke all on table public.ai_assistant_requests from anon, authenticated;
