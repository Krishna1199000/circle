-- Phase 3 & 4 features: chat reactions/photos, push notifications, posts & reels,
-- snaps & stories, badge claims, and scheduled media cleanup.

create extension if not exists pg_net with schema extensions;

-- ─────────────────────────────────────────────────────────────
-- Chat: photos, shared posts, reactions (§9)
-- ─────────────────────────────────────────────────────────────
create table public.message_reactions (
  message_id  uuid not null references public.messages (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  emoji       text not null check (emoji in ('❤️', '😂', '😮', '🔥', '👏')),
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;

create or replace function private.is_message_member(msg uuid, uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.messages m
    where m.id = msg and private.is_conversation_member(m.conversation_id, uid)
  )
$$;

create policy "reactions: members read" on public.message_reactions
  for select to authenticated using (private.is_message_member(message_id, auth.uid()));
create policy "reactions: react" on public.message_reactions
  for insert to authenticated with check (user_id = auth.uid() and private.is_message_member(message_id, auth.uid()));
create policy "reactions: change own" on public.message_reactions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reactions: remove own" on public.message_reactions
  for delete to authenticated using (user_id = auth.uid());

-- Photos must live in the sender's folder for this conversation
drop policy "messages: members send" on public.messages;
create policy "messages: members send" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and private.is_conversation_member(conversation_id, auth.uid())
    and (type <> 'image' or media_path like auth.uid()::text || '/' || conversation_id::text || '/%')
  );

alter publication supabase_realtime add table public.message_reactions;

-- ─────────────────────────────────────────────────────────────
-- Push notifications (§14) — Expo push tokens
-- ─────────────────────────────────────────────────────────────
create table public.push_tokens (
  token       text primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  platform    text,
  updated_at  timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
create policy "push tokens: read own" on public.push_tokens
  for select to authenticated using (user_id = auth.uid());

create or replace function public.register_push_token(push_token text, device_platform text)
returns void language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (push_token, auth.uid(), device_platform, now())
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
$$;

create or replace function public.unregister_push_token(push_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = push_token and user_id = auth.uid();
$$;

-- ─────────────────────────────────────────────────────────────
-- Posts & reels (§11.1) — visible to your Circle only
-- ─────────────────────────────────────────────────────────────
create or replace function private.can_see_post(post uuid, viewer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and (
        p.user_id = viewer
        or (p.moderation_status = 'approved' and private.is_connected(viewer, p.user_id))
      )
  )
$$;

create policy "posts: circle read" on public.posts
  for select to authenticated using (private.can_see_post(id, auth.uid()));
create policy "posts: delete own" on public.posts
  for delete to authenticated using (user_id = auth.uid());
create policy "post media: circle read" on public.post_media
  for select to authenticated using (private.can_see_post(post_id, auth.uid()));
create policy "likes: read" on public.likes
  for select to authenticated using (private.can_see_post(post_id, auth.uid()));
create policy "likes: like" on public.likes
  for insert to authenticated with check (user_id = auth.uid() and private.can_see_post(post_id, auth.uid()));
create policy "likes: unlike" on public.likes
  for delete to authenticated using (user_id = auth.uid());
create policy "comments: read" on public.comments
  for select to authenticated using (private.can_see_post(post_id, auth.uid()));
create policy "comments: delete own or on own post" on public.comments
  for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

create or replace function private.first_photo(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select storage_path from public.profile_photos
  where user_id = uid and moderation_status = 'approved'
  order by position limit 1
$$;

create or replace function private.post_json(p public.posts, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'first_name', pr.first_name,
    'avatar_path', private.first_photo(p.user_id),
    'type', p.type,
    'caption', p.caption,
    'created_at', p.created_at,
    'venue_name', (select v.name from public.venues v where v.id = p.venue_id),
    'media', coalesce((
      select jsonb_agg(jsonb_build_object(
        'path', m.url_or_playback_id, 'poster_path', m.poster_path, 'media_type', m.media_type,
        'width', m.width, 'height', m.height, 'duration_s', m.duration_s
      ) order by m.position)
      from public.post_media m where m.post_id = p.id), '[]'::jsonb),
    'like_count', (select count(*) from public.likes l where l.post_id = p.id),
    'liked', exists (select 1 from public.likes l where l.post_id = p.id and l.user_id = viewer),
    'comment_count', (select count(*) from public.comments c where c.post_id = p.id),
    'is_mine', p.user_id = viewer
  )
  from public.profiles pr where pr.id = p.user_id
$$;

create or replace function public.create_post(post_type text, post_caption text, media jsonb, venue uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  prefix text := auth.uid()::text || '/';
  item jsonb;
  n int;
  i int := 0;
  pid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if post_type not in ('photo', 'reel') or jsonb_typeof(media) <> 'array' then raise exception 'invalid_post'; end if;
  n := jsonb_array_length(media);
  if n = 0 or (post_type = 'photo' and n > 10) or (post_type = 'reel' and n <> 1) then raise exception 'invalid_post'; end if;
  if post_caption is not null and char_length(post_caption) > 2200 then raise exception 'invalid_post'; end if;

  for item in select * from jsonb_array_elements(media) loop
    if left(coalesce(item->>'path', ''), length(prefix)) <> prefix
       or (item->>'poster_path' is not null and left(item->>'poster_path', length(prefix)) <> prefix) then
      raise exception 'invalid_post';
    end if;
    if post_type = 'reel' and coalesce((item->>'duration_s')::numeric, 0) > 61 then
      raise exception 'reel_too_long';
    end if;
  end loop;

  -- TODO(moderation): insert as 'pending' once an automated moderation step exists (claude.md §11.1)
  insert into public.posts (user_id, type, caption, venue_id, moderation_status)
  values (me, post_type, nullif(trim(post_caption), ''), venue, 'approved')
  returning id into pid;

  for item in select * from jsonb_array_elements(media) loop
    insert into public.post_media (post_id, url_or_playback_id, poster_path, media_type, width, height, duration_s, position)
    values (
      pid, item->>'path', item->>'poster_path',
      case when post_type = 'reel' then 'video' else 'photo' end,
      (item->>'width')::int, (item->>'height')::int, (item->>'duration_s')::real, i
    );
    i := i + 1;
  end loop;

  return pid;
end $$;

-- Circle feed. Filter by type (reels tab) or author (profile grid). Cursor = created_at of the last item.
create or replace function public.circle_feed(
  before timestamptz default null,
  post_type text default null,
  author uuid default null,
  max_count int default 20
)
returns setof jsonb language sql stable security definer set search_path = public as $$
  select private.post_json(p, auth.uid())
  from public.posts p
  where (p.user_id = auth.uid() or (p.moderation_status = 'approved' and private.is_connected(auth.uid(), p.user_id)))
    and (circle_feed.post_type is null or p.type = circle_feed.post_type)
    and (circle_feed.author is null or p.user_id = circle_feed.author)
    and (circle_feed.before is null or p.created_at < circle_feed.before)
  order by p.created_at desc
  limit least(coalesce(max_count, 20), 50)
$$;

create or replace function public.get_post(target uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.posts;
begin
  if not private.can_see_post(target, auth.uid()) then raise exception 'not_found'; end if;
  select * into p from public.posts where id = target;
  return private.post_json(p, auth.uid());
end $$;

create or replace function public.toggle_like(target uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not private.can_see_post(target, auth.uid()) then raise exception 'not_found'; end if;
  if exists (select 1 from public.likes where post_id = target and user_id = auth.uid()) then
    delete from public.likes where post_id = target and user_id = auth.uid();
    return false;
  end if;
  insert into public.likes (user_id, post_id) values (auth.uid(), target);
  return true;
end $$;

-- Commenters you aren't connected to appear as an initial (§2.2)
create or replace function public.post_comments(target uuid)
returns table (id uuid, user_id uuid, display_name text, is_initial boolean, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not private.can_see_post(target, auth.uid()) then raise exception 'not_found'; end if;
  return query
  select c.id, c.user_id,
    case when c.user_id = auth.uid() or private.is_connected(auth.uid(), c.user_id)
      then pr.first_name else upper(left(pr.first_name, 1)) end,
    not (c.user_id = auth.uid() or private.is_connected(auth.uid(), c.user_id)),
    c.body, c.created_at
  from public.comments c
  join public.profiles pr on pr.id = c.user_id
  where c.post_id = target and not private.is_blocked(auth.uid(), c.user_id)
  order by c.created_at;
end $$;

create or replace function public.add_comment(target uuid, comment_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if not private.can_see_post(target, auth.uid()) then raise exception 'not_found'; end if;
  if char_length(trim(comment_body)) = 0 or char_length(comment_body) > 500 then raise exception 'invalid_comment'; end if;
  insert into public.comments (post_id, user_id, body) values (target, auth.uid(), trim(comment_body)) returning id into cid;
  return cid;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Snaps & stories (§11.2)
-- Snap media is never readable by clients directly: the open-snap function issues a 60 s URL once.
-- ─────────────────────────────────────────────────────────────
create policy "stories: circle read" on public.stories
  for select to authenticated
  using (user_id = auth.uid() or (expires_at > now() and private.is_connected(auth.uid(), user_id)));
create policy "stories: delete own" on public.stories
  for delete to authenticated using (user_id = auth.uid());
create policy "story views: owner sees viewers" on public.story_views
  for select to authenticated
  using (viewer_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid()));
create policy "snaps: sender reads own" on public.snaps
  for select to authenticated using (sender_id = auth.uid());
create policy "snap recipients: involved" on public.snap_recipients
  for select to authenticated
  using (recipient_id = auth.uid() or exists (select 1 from public.snaps s where s.id = snap_id and s.sender_id = auth.uid()));

alter publication supabase_realtime add table public.snap_recipients;

create or replace function public.send_snap(media_key text, snap_media_type text, recipients uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  sid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if left(media_key, 37) <> me::text || '/' or snap_media_type not in ('photo', 'video') then raise exception 'invalid_snap'; end if;
  if coalesce(cardinality(recipients), 0) = 0 or cardinality(recipients) > 20 then raise exception 'invalid_snap'; end if;
  if exists (select 1 from unnest(recipients) r where not private.is_connected(me, r)) then raise exception 'not_connected'; end if;

  insert into public.snaps (sender_id, media_key, media_type) values (me, media_key, snap_media_type) returning id into sid;
  insert into public.snap_recipients (snap_id, recipient_id)
  select sid, r from (select distinct unnest(recipients) r) x;
  return sid;
end $$;

create or replace function public.post_story(media_key text, story_media_type text)
returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if left(media_key, 37) <> auth.uid()::text || '/' or story_media_type not in ('photo', 'video') then
    raise exception 'invalid_story';
  end if;
  insert into public.stories (user_id, media_key, media_type) values (auth.uid(), media_key, story_media_type)
  returning id into sid;
  return sid;
end $$;

create or replace function public.snap_inbox()
returns table (snap_id uuid, sender_id uuid, first_name text, photo_path text, media_type text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.sender_id, p.first_name, private.first_photo(s.sender_id), s.media_type, s.created_at
  from public.snap_recipients r
  join public.snaps s on s.id = r.snap_id
  join public.profiles p on p.id = s.sender_id
  where r.recipient_id = auth.uid() and r.viewed_at is null and s.expires_at > now()
    and private.is_connected(auth.uid(), s.sender_id)
  order by s.created_at
$$;

create or replace function public.circle_stories()
returns table (user_id uuid, first_name text, photo_path text, is_self boolean, all_viewed boolean, stories jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, private.first_photo(p.id), p.id = auth.uid(),
    bool_and(exists (select 1 from public.story_views v where v.story_id = s.id and v.viewer_id = auth.uid()) or p.id = auth.uid()),
    jsonb_agg(jsonb_build_object(
      'id', s.id, 'media_key', s.media_key, 'media_type', s.media_type, 'created_at', s.created_at
    ) order by s.created_at)
  from public.stories s
  join public.profiles p on p.id = s.user_id
  where s.expires_at > now()
    and (s.user_id = auth.uid() or private.is_connected(auth.uid(), s.user_id))
  group by p.id, p.first_name
  order by p.id = auth.uid() desc, 5 asc, max(s.created_at) desc
$$;

create or replace function public.mark_story_viewed(story uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.stories s
    where s.id = story and s.expires_at > now() and private.is_connected(auth.uid(), s.user_id)
  ) then
    insert into public.story_views (story_id, viewer_id) values (story, auth.uid()) on conflict do nothing;
  end if;
end $$;

create or replace function public.report_snap_screenshot(snap uuid)
returns void language sql security definer set search_path = public as $$
  update public.snap_recipients set screenshot_at = now()
  where snap_id = snap and recipient_id = auth.uid() and screenshot_at is null;
$$;

-- ─────────────────────────────────────────────────────────────
-- Badges (§10.3, §10.4)
-- ─────────────────────────────────────────────────────────────

-- Places the user can claim a badge for: presence or ≥ 2 accurate pings inside in the last 24 h
create or replace function public.claimable_places()
returns table (venue_id uuid, name text, category text, last_seen timestamptz, event_id uuid, event_name text)
language sql stable security definer set search_path = public, extensions as $$
  with pres as (
    select vp.venue_id, max(vp.last_seen_at) as last_seen
    from public.venue_presence vp
    where vp.user_id = auth.uid() and vp.last_seen_at > now() - interval '24 hours'
    group by vp.venue_id
  ), pings as (
    select v.id as venue_id, max(lp.recorded_at) as last_seen
    from public.location_pings lp
    join public.venues v on st_dwithin(v.geog, lp.geog, 300) and private.inside_venue(v, lp.geog)
    where lp.user_id = auth.uid() and lp.recorded_at > now() - interval '24 hours'
      and not lp.is_mocked and lp.accuracy_m <= 50
    group by v.id
    having count(*) >= 2
  ), places as (
    select x.venue_id, max(x.last_seen) as last_seen from (select * from pres union all select * from pings) x
    group by x.venue_id
  )
  select v.id, v.name, v.category, pl.last_seen, e.id, e.name
  from places pl
  join public.venues v on v.id = pl.venue_id
  left join lateral (
    select ev.id, ev.name from public.events ev
    where ev.venue_id = v.id
      and ev.starts_at - interval '1 hour' <= pl.last_seen
      and ev.ends_at + interval '1 hour' >= pl.last_seen - interval '3 hours'
    order by ev.starts_at desc limit 1
  ) e on true
  order by pl.last_seen desc
$$;

create or replace function private.badge_icon(category text)
returns text language sql immutable as $$
  select case category
    when 'club' then 'music' when 'bar' then 'drink' when 'lounge' then 'drink'
    when 'restaurant' then 'dining' when 'cafe' then 'coffee'
    when 'concert_venue' then 'stage' when 'event' then 'ticket' else 'star' end
$$;

-- Evidence for a claim (called by the claim-badge function with the service role only)
create or replace function public.badge_evidence(
  p_user uuid, p_venue uuid, p_event uuid, p_lat double precision, p_lng double precision, p_captured_at timestamptz
)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v public.venues;
  e public.events;
  win_start timestamptz := now() - interval '24 hours';
  win_end timestamptz := now();
  location_match boolean;
  capture_in_venue boolean := false;
  live_photo boolean;
  visits int;
begin
  select * into v from public.venues where id = p_venue;
  if v.id is null then raise exception 'not_found'; end if;

  if p_event is not null then
    select * into e from public.events where id = p_event and venue_id = p_venue;
    if e.id is null then raise exception 'not_found'; end if;
    if now() > e.ends_at + interval '24 hours' then raise exception 'claim_window_closed'; end if;
    win_start := e.starts_at - interval '1 hour';
    win_end := least(now(), e.ends_at + interval '1 hour');
  end if;

  location_match :=
    exists (
      select 1 from public.venue_presence vp
      where vp.user_id = p_user and vp.venue_id = p_venue
        and vp.entered_at <= win_end and vp.last_seen_at >= win_start
    )
    or (
      select count(*) from public.location_pings lp
      where lp.user_id = p_user and lp.recorded_at between win_start and win_end
        and not lp.is_mocked and lp.accuracy_m <= 50 and private.inside_venue(v, lp.geog)
    ) >= 2;

  live_photo := p_captured_at between now() - interval '30 minutes' and now() + interval '2 minutes';

  if p_lat is not null and p_lng is not null then
    capture_in_venue := private.inside_venue(v, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::extensions.geography);
  end if;

  select count(distinct date(vp.entered_at)) into visits
  from public.venue_presence vp where vp.user_id = p_user and vp.venue_id = p_venue;

  return jsonb_build_object(
    'location_match', location_match,
    'live_photo', live_photo,
    'capture_in_venue', capture_in_venue,
    'visits', greatest(visits, 1)
  );
end $$;

-- Creates the badge (and tier) if needed and records the user's claim. Service role only.
create or replace function public.grant_badge(
  p_user uuid, p_venue uuid, p_event uuid, p_status text, p_confidence numeric,
  p_proof_path text, p_captured_at timestamptz, p_lat double precision, p_lng double precision, p_hash text, p_visits int
)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v public.venues;
  e public.events;
  tier_name text;
  bid uuid;
  ub public.user_badges;
  proof extensions.geography;
begin
  select * into v from public.venues where id = p_venue;
  if p_lat is not null and p_lng is not null then
    proof := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;

  if p_event is not null then
    select * into e from public.events where id = p_event;
    insert into public.badges (type, venue_id, event_id, name, subtitle, icon_key)
    values ('event', v.id, e.id, e.name, v.name || ' · ' || to_char(e.starts_at, 'Mon YYYY'), 'ticket')
    on conflict (event_id) where type = 'event' do update set name = excluded.name
    returning id into bid;
  else
    tier_name := case when p_visits >= 15 then 'insider' when p_visits >= 5 then 'regular' else 'visited' end;
    insert into public.badges (type, venue_id, name, subtitle, tier, icon_key)
    values ('venue', v.id, v.name, initcap(tier_name) || coalesce(' · ' || v.city, ''), tier_name, private.badge_icon(v.category))
    on conflict (venue_id, tier) where type = 'venue' do update set name = excluded.name
    returning id into bid;

    -- A higher tier replaces the lower one on the shelf
    if p_status = 'verified' then
      delete from public.user_badges x
      using public.badges b
      where x.badge_id = b.id and x.user_id = p_user and b.type = 'venue' and b.venue_id = v.id and b.id <> bid
        and array_position(array['visited', 'regular', 'insider'], b.tier)
            < array_position(array['visited', 'regular', 'insider'], tier_name);
    end if;
  end if;

  insert into public.user_badges (
    user_id, badge_id, status, confidence, proof_media_path, proof_captured_at, proof_geog, proof_hash, verified_at
  )
  values (
    p_user, bid, p_status, p_confidence, p_proof_path, p_captured_at, proof, p_hash,
    case when p_status = 'verified' then now() end
  )
  on conflict (user_id, badge_id) do update set
    status = case when public.user_badges.status = 'verified' then 'verified' else excluded.status end,
    confidence = greatest(public.user_badges.confidence, excluded.confidence),
    proof_media_path = excluded.proof_media_path,
    proof_captured_at = excluded.proof_captured_at,
    proof_geog = excluded.proof_geog,
    proof_hash = excluded.proof_hash,
    verified_at = coalesce(public.user_badges.verified_at, excluded.verified_at)
  returning * into ub;

  return (
    select jsonb_build_object(
      'id', b.id, 'name', b.name, 'subtitle', b.subtitle, 'type', b.type, 'tier', b.tier,
      'icon_key', b.icon_key, 'status', ub.status, 'verified_at', ub.verified_at
    )
    from public.badges b where b.id = ub.badge_id
  );
end $$;

-- Collection badges ("5 concerts in 2026", "10 clubs"). Service role only.
create or replace function public.award_collections(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  yr text := to_char(now(), 'YYYY');
  concerts int;
  clubs int;
  bid uuid;
begin
  select count(*) into concerts
  from public.user_badges ub join public.badges b on b.id = ub.badge_id
  left join public.venues v on v.id = b.venue_id
  left join public.events e on e.id = b.event_id
  where ub.user_id = p_user and ub.status = 'verified' and to_char(ub.verified_at, 'YYYY') = yr
    and (e.category ilike 'concert%' or v.category = 'concert_venue');

  if concerts >= 5 then
    insert into public.badges (type, name, subtitle, icon_key)
    values ('collection', '5 concerts in ' || yr, 'Collection', 'stage')
    on conflict (name) where type = 'collection' do update set subtitle = excluded.subtitle
    returning id into bid;
    insert into public.user_badges (user_id, badge_id, status, confidence, verified_at)
    values (p_user, bid, 'verified', 1, now()) on conflict do nothing;
  end if;

  select count(distinct b.venue_id) into clubs
  from public.user_badges ub join public.badges b on b.id = ub.badge_id
  join public.venues v on v.id = b.venue_id
  where ub.user_id = p_user and ub.status = 'verified' and v.category = 'club';

  if clubs >= 10 then
    insert into public.badges (type, name, subtitle, icon_key)
    values ('collection', '10 clubs', 'Collection', 'music')
    on conflict (name) where type = 'collection' do update set subtitle = excluded.subtitle
    returning id into bid;
    insert into public.user_badges (user_id, badge_id, status, confidence, verified_at)
    values (p_user, bid, 'verified', 1, now()) on conflict do nothing;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Storage for posts, stories and snaps
-- ─────────────────────────────────────────────────────────────
create policy "post-media: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post-media: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post-media: owner or circle read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'post-media' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or private.is_connected(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  );

create policy "stories: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "stories: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "stories: owner or circle read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'stories' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or private.is_connected(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  );

-- Snaps: write-only for the sender. Viewing goes through open-snap (service role, 60 s URL).
create policy "snaps: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'snaps' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────
-- Calling Edge Functions from the database (push + cleanup)
-- Needs two Vault secrets (run once in the SQL editor):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the FUNCTIONS_SECRET function secret>', 'functions_secret');
-- Until they exist, these calls are skipped silently.
-- ─────────────────────────────────────────────────────────────
create or replace function private.invoke_function(fn text, payload jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  base text;
  secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'functions_secret';
  if base is null or secret is null then return; end if;
  perform net.http_post(
    url := base || '/functions/v1/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-circle-secret', secret),
    body := payload
  );
end $$;

create or replace function private.push_on_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.invoke_function('push', jsonb_build_object(
    'table', TG_TABLE_NAME,
    'type', TG_OP,
    'record', to_jsonb(new),
    'old_record', case when TG_OP = 'UPDATE' then to_jsonb(old) end
  ));
  return new;
end $$;

create trigger messages_push after insert on public.messages
  for each row execute function private.push_on_change();
create trigger requests_push after insert or update of status on public.requests
  for each row execute function private.push_on_change();
create trigger snap_recipients_push after insert or update of screenshot_at on public.snap_recipients
  for each row execute function private.push_on_change();
create trigger user_badges_push after insert or update of status on public.user_badges
  for each row execute function private.push_on_change();

-- Deletes viewed/expired snap files, expired stories, and orphaned post files
select cron.schedule('circle-media-cleanup', '*/10 * * * *',
  $$ select private.invoke_function('media-cleanup', '{}'::jsonb) $$);

-- ─────────────────────────────────────────────────────────────
-- Privileges
-- ─────────────────────────────────────────────────────────────
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_connected(uuid, uuid) to authenticated;
grant execute on function private.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function private.is_message_member(uuid, uuid) to authenticated;
grant execute on function private.can_see_post(uuid, uuid) to authenticated;

do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'register_push_token', 'unregister_push_token', 'create_post', 'circle_feed', 'get_post',
        'toggle_like', 'post_comments', 'add_comment', 'send_snap', 'post_story', 'snap_inbox',
        'circle_stories', 'mark_story_viewed', 'report_snap_screenshot', 'claimable_places',
        'badge_evidence', 'grant_badge', 'award_collections'
      )
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    if fn.proname in ('badge_evidence', 'grant_badge', 'award_collections') then
      -- Server-only: the claim-badge function calls these with the service role
      execute format('revoke all on function %s from authenticated', fn.sig);
      execute format('grant execute on function %s to service_role', fn.sig);
    else
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end $$;
