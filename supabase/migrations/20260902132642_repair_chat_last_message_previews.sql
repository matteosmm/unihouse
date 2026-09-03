-- Messages are inserted by a chat participant, but the denormalised preview
-- belongs to the chat row. Run the trigger as its owner so RLS on chats cannot
-- prevent an otherwise valid message from updating its own preview.
create or replace function public.update_chat_last_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chats
  set
    last_message = new.message,
    last_message_at = new.created_at,
    updated_at = now()
  where id = new.chat_id
    and (last_message_at is null or last_message_at <= new.created_at);

  return new;
end;
$$;

revoke all on function public.update_chat_last_message() from public, anon, authenticated;

-- Repair chats written while the old invoker trigger was blocked by RLS.
with latest_messages as (
  select distinct on (chat_id)
    chat_id,
    message,
    created_at
  from public.chat_messages
  order by chat_id, created_at desc, id desc
)
update public.chats chat
set
  last_message = latest.message,
  last_message_at = latest.created_at,
  updated_at = now()
from latest_messages latest
where chat.id = latest.chat_id
  and (
    chat.last_message is distinct from latest.message
    or chat.last_message_at is distinct from latest.created_at
  );
