-- Deleting an account, the Instagram way: the person's data goes, but their chats stay.
--
-- Before, delete-account removed the auth user and every row cascaded, including the other
-- person's whole chat history. Now the account is retired instead:
--   · the profile is blanked: name becomes "Circle user", no photos, no username, no birthday
--   · everything the user owned is deleted exactly as the old cascade would have done it
--     (photos, answers, location, badges, posts, vlogs, memes, snaps, stories, requests...)
--   · kept: connections, conversations, messages and reactions (so the other person's chat
--     history survives), campus group messages, and reports (moderation history)
--   · nobody can send them anything new; their profile reads "User not found"
-- The edge function then deletes their storage files, bans the login and frees their email.

alter table public.profiles add column if not exists deleted_at timestamptz;

create or replace function private.is_deleted(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and deleted_at is not null)
$$;
grant execute on function private.is_deleted(uuid) to authenticated;

-- Tables that survive a deletion (their rows are other people's history too)
create or replace function private.retire_account(uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  fk record;
  keep constant text[] := array[
    'profiles', 'connections', 'conversations', 'messages', 'message_reactions',
    'campus_group_messages', 'reports'
  ];
begin
  if uid is null then raise exception 'no_user'; end if;

  -- Every foreign key pointing at the user, one column each. Do what deleting the user would
  -- have done (cascade → delete the row, set null → clear the column), except for kept tables.
  for fk in
    select c.conrelid::regclass as tbl, cl.relname as name, a.attname as col, c.confdeltype as action
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and n.nspname = 'public'
      and cardinality(c.conkey) = 1
      and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass)
      and cl.relname::text <> all (keep)
  loop
    begin
      if fk.action = 'c' then
        execute format('delete from %s where %I = $1', fk.tbl, fk.col) using uid;
      elsif fk.action = 'n' then
        execute format('update %s set %I = null where %I = $1', fk.tbl, fk.col, fk.col) using uid;
      end if;
    exception when others then
      -- One awkward table (a restrict somewhere) must not stop the rest of the deletion
      raise warning 'retire_account: % .% skipped: %', fk.name, fk.col, sqlerrm;
    end;
  end loop;

  update public.profiles set
    first_name = 'Circle user',
    full_name = null,
    username = null,
    dob = null,
    gender = null,
    interested_in = '{}',
    city = null,
    bio = null,
    instagram_handle = null,
    ghost_mode = true,
    show_at_venues = false,
    deleted_at = now(),
    updated_at = now()
  where id = uid;
end $$;
revoke all on function private.retire_account(uuid) from public, anon, authenticated;

-- Called by the delete-account edge function (service role) for the signed-in user
create or replace function public.retire_account(target uuid)
returns void language sql security definer set search_path = public as $$
  select private.retire_account(target)
$$;
revoke all on function public.retire_account(uuid) from public, anon, authenticated;
grant execute on function public.retire_account(uuid) to service_role;

-- Nobody can message a deleted account (their old messages stay readable)
create or replace function private.no_messages_to_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1
    from public.conversations c
    join public.connections k on k.id = c.connection_id
    join public.profiles p on p.id in (k.user_a, k.user_b)
    where c.id = new.conversation_id and p.deleted_at is not null
  ) then
    raise exception 'account_deleted' using hint = 'This account is no longer on Circle.';
  end if;
  return new;
end $$;
drop trigger if exists messages_no_deleted on public.messages;
create trigger messages_no_deleted before insert on public.messages
  for each row execute function private.no_messages_to_deleted();

-- Requests can't be sent to a deleted account either
create or replace function private.no_requests_to_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if private.is_deleted(new.to_user) or private.is_deleted(new.from_user) then
    raise exception 'account_deleted' using hint = 'This account is no longer on Circle.';
  end if;
  return new;
end $$;
drop trigger if exists requests_no_deleted on public.requests;
create trigger requests_no_deleted before insert on public.requests
  for each row execute function private.no_requests_to_deleted();

-- Their profile: "User not found"
create or replace function public.get_user_view(target uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if private.is_deleted(target) then
    return jsonb_build_object('view', 'deleted', 'id', target);
  end if;
  v := private.get_user_view_base(target);
  if v->>'view' = 'full' then
    v := v || jsonb_build_object('username', (select p.username from public.profiles p where p.id = target));
  else
    v := v || jsonb_build_object('photos', coalesce((
      select jsonb_agg(ph.storage_path order by ph.position)
      from public.profile_photos ph
      where ph.user_id = target and ph.moderation_status = 'approved'
    ), '[]'::jsonb));
  end if;
  return v;
end $$;

-- The chat list keeps their conversation, flagged so the app can show "Circle user"
drop function if exists public.my_conversations();
create function public.my_conversations()
returns table (
  conversation_id uuid,
  user_id uuid,
  first_name text,
  photo_path text,
  last_body text,
  last_type text,
  last_sender uuid,
  last_at timestamptz,
  unread int,
  deleted boolean
)
language sql stable security definer set search_path = public as $$
  select c.id, p.id, p.first_name,
    (select ph.storage_path from public.profile_photos ph
     where ph.user_id = p.id and ph.moderation_status = 'approved' order by ph.position limit 1),
    m.body, m.type, m.sender_id, coalesce(m.created_at, c.created_at),
    (select count(*)::int from public.messages u
     where u.conversation_id = c.id and u.sender_id <> auth.uid() and u.read_at is null),
    p.deleted_at is not null
  from public.conversations c
  join public.connections k on k.id = c.connection_id
  join public.profiles p on p.id = case when k.user_a = auth.uid() then k.user_b else k.user_a end
  left join lateral (
    select body, type, sender_id, created_at from public.messages
    where conversation_id = c.id order by created_at desc limit 1
  ) m on true
  where auth.uid() in (k.user_a, k.user_b)
  order by coalesce(m.created_at, c.created_at) desc
$$;
revoke all on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- Your circle and squad radar drop deleted accounts (the chat stays in Inbox)
create or replace function public.circle_people()
returns table (user_id uuid, first_name text, full_name text, photo_path text, connected_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, p.full_name,
    (select ph.storage_path from public.profile_photos ph
     where ph.user_id = p.id and ph.moderation_status = 'approved' order by ph.position limit 1),
    k.created_at
  from public.connections k
  join public.profiles p on p.id = case when k.user_a = auth.uid() then k.user_b else k.user_a end
  where auth.uid() in (k.user_a, k.user_b)
    and p.deleted_at is null
  order by k.created_at desc
$$;

create or replace function public.squad_radar()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  my_loc extensions.geography;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select l.geog into my_loc from public.user_locations l where l.user_id = me;

  return coalesce((
    select jsonb_agg(m order by (m->>'live')::boolean desc, (m->>'min')::int nulls last)
    from (
      select jsonb_build_object(
        'user_id', p.id,
        'first_name', p.first_name,
        'photo', private.first_photo(p.id),
        'place_id', v.id,
        'place_name', v.name,
        'kind', case when v.id is null then null else private.place_kind(v.category) end,
        'area', coalesce(v.address, v.city),
        'image', null,
        'distance_m', case when v.id is null or my_loc is null then null else round(st_distance(v.geog, my_loc) / 10) * 10 end,
        'min', case when pr.entered_at is null then null else greatest(1, floor(extract(epoch from now() - pr.entered_at) / 60))::int end,
        'live', v.id is not null,
        'crowd', case when v.id is null then null else (select count(*) from private.visible_presence(me) x where x.venue_id = v.id) end
      ) as m
      from public.connections c
      join public.profiles p on p.id = case when c.user_a = me then c.user_b else c.user_a end
      left join private.visible_presence(me) pr on pr.user_id = p.id
      left join public.venues v on v.id = pr.venue_id
      where (c.user_a = me or c.user_b = me)
        and p.deleted_at is null
        and not private.is_blocked(me, p.id)
    ) s
  ), '[]'::jsonb);
end $$;
