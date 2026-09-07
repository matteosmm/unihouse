-- Food is a first-class marketplace category, and chat badges depend on
-- realtime message inserts/updates while keeping message rows out of the
-- general notification feed.

alter table public.marketplace_items
  drop constraint if exists marketplace_items_category_check;

alter table public.marketplace_items
  add constraint marketplace_items_category_check
  check (category = any (array[
    'electronics'::text,
    'books'::text,
    'furniture'::text,
    'clothing'::text,
    'food'::text,
    'other'::text
  ]));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end
$$;
