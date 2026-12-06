-- Edit and delete (for everyone) on chat messages. Only the sender can do either; edits are allowed
-- for 15 minutes after sending. A deleted message keeps its row (so the thread keeps its shape) but
-- loses its content: type becomes 'deleted', body and media are cleared.

alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check check (type in ('text', 'image', 'share', 'deleted'));

-- Realtime UPDATE events should carry the whole row
alter table public.messages replica identity full;

create or replace function public.edit_message(message uuid, new_body text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = message;
  if m.id is null or m.sender_id <> auth.uid() then raise exception 'not_found'; end if;
  if m.type <> 'text' then raise exception 'not_editable'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'edit_window_passed'; end if;
  if new_body is null or char_length(btrim(new_body)) = 0 then raise exception 'empty'; end if;
  if char_length(new_body) > 2000 then raise exception 'too_long'; end if;
  update public.messages set body = btrim(new_body), edited_at = now() where id = message;
end $$;

-- Returns the media path (if any) so the sender's app can remove the file from storage
create or replace function public.delete_message(message uuid)
returns text language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = message;
  if m.id is null or m.sender_id <> auth.uid() then raise exception 'not_found'; end if;
  if m.type = 'deleted' then return null; end if;
  update public.messages
    set type = 'deleted', body = null, media_path = null, deleted_at = now()
    where id = message;
  delete from public.message_reactions where message_id = message;
  return m.media_path;
end $$;

revoke all on function public.edit_message(uuid, text) from public, anon;
revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
