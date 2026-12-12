-- Stories and snaps carry the look they were shared with (a colour filter, drawn by the app over
-- the photo or video), and your own stories show how many people have seen them.

alter table public.stories add column if not exists filter text;
alter table public.snaps   add column if not exists filter text;

-- Only names the app knows; anything else is stored as no filter
create or replace function private.clean_filter(f text)
returns text language sql immutable as $$
  select case when f in ('bright', 'golden', 'ice', 'noir', 'film', 'faded', 'club') then f end
$$;

drop function if exists public.post_story(text, text);
create or replace function public.post_story(media_key text, story_media_type text, story_filter text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if left(media_key, 37) <> auth.uid()::text || '/' or story_media_type not in ('photo', 'video') then
    raise exception 'invalid_story';
  end if;
  insert into public.stories (user_id, media_key, media_type, filter)
  values (auth.uid(), media_key, story_media_type, private.clean_filter(story_filter))
  returning id into sid;
  return sid;
end $$;

drop function if exists public.send_snap(text, text, uuid[]);
create or replace function public.send_snap(media_key text, snap_media_type text, recipients uuid[], snap_filter text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  sid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if left(media_key, 37) <> me::text || '/' or snap_media_type not in ('photo', 'video') then raise exception 'invalid_snap'; end if;
  if coalesce(cardinality(recipients), 0) = 0 or cardinality(recipients) > 20 then raise exception 'invalid_snap'; end if;
  if exists (select 1 from unnest(recipients) r where not private.is_connected(me, r)) then raise exception 'not_connected'; end if;

  insert into public.snaps (sender_id, media_key, media_type, filter)
  values (me, media_key, snap_media_type, private.clean_filter(snap_filter)) returning id into sid;
  insert into public.snap_recipients (snap_id, recipient_id)
  select sid, r from (select distinct unnest(recipients) r) x;
  return sid;
end $$;

create or replace function public.circle_stories()
returns table (user_id uuid, first_name text, photo_path text, is_self boolean, all_viewed boolean, stories jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, private.first_photo(p.id), p.id = auth.uid(),
    bool_and(exists (select 1 from public.story_views v where v.story_id = s.id and v.viewer_id = auth.uid()) or p.id = auth.uid()),
    jsonb_agg(jsonb_build_object(
      'id', s.id, 'media_key', s.media_key, 'media_type', s.media_type, 'created_at', s.created_at,
      'filter', s.filter,
      -- Only the owner learns how many people watched
      'views', case when p.id = auth.uid() then (select count(*) from public.story_views v where v.story_id = s.id) end
    ) order by s.created_at)
  from public.stories s
  join public.profiles p on p.id = s.user_id
  where s.expires_at > now()
    and (s.user_id = auth.uid() or private.is_connected(auth.uid(), s.user_id))
  group by p.id, p.first_name
  order by p.id = auth.uid() desc, 5 asc, max(s.created_at) desc
$$;

-- Who watched your story (owner only), newest first
create or replace function public.story_viewers(story uuid)
returns table (user_id uuid, first_name text, photo_path text, viewed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.viewer_id, p.first_name, private.first_photo(v.viewer_id), v.viewed_at
  from public.story_views v
  join public.stories s on s.id = v.story_id
  join public.profiles p on p.id = v.viewer_id
  where v.story_id = story and s.user_id = auth.uid()
  order by v.viewed_at desc
  limit 500
$$;

revoke all on function public.post_story(text, text, text) from public, anon;
revoke all on function public.send_snap(text, text, uuid[], text) from public, anon;
revoke all on function public.story_viewers(uuid) from public, anon;
grant execute on function public.post_story(text, text, text) to authenticated;
grant execute on function public.send_snap(text, text, uuid[], text) to authenticated;
grant execute on function public.story_viewers(uuid) to authenticated;
grant execute on function public.circle_stories() to authenticated;
