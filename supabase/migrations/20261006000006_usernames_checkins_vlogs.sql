-- Circle, second shape: unique usernames, 3 m check-ins with venue codes, highlights that build
-- themselves from check-in photos, and vlogs (replacing posts/reels in the app).
--
-- Explore (clubs, events, bookings), house parties, games and live streams run on the app's demo
-- data for now; their tables come with the Places/ticketing integration.

-- ─────────────────────────────────────────────────────────────
-- Usernames: unique, Instagram-style (a–z, 0–9, dot, underscore)
-- ─────────────────────────────────────────────────────────────
alter table public.profiles
  add column username text check (username ~ '^[a-z0-9._]{3,24}$');
create unique index profiles_username on public.profiles (username);

create table public.reserved_usernames (username text primary key);
alter table public.reserved_usernames enable row level security;
insert into public.reserved_usernames (username) values
  ('circle'), ('admin'), ('support'), ('help'), ('official'), ('team'), ('root'), ('me'), ('settings'), ('explore')
on conflict do nothing;

create or replace function private.username_taken(u text, me uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reserved_usernames r where r.username = u)
      or exists (select 1 from public.profiles p where p.username = u and p.id <> me)
$$;

create or replace function public.check_username(username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  u text := lower(regexp_replace(trim(check_username.username), '^@', ''));
  suggestions text[];
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if u !~ '^[a-z0-9._]{3,24}$' then
    return jsonb_build_object('available', false, 'reason', 'Use 3–24 letters, numbers, dots or underscores.', 'suggestions', '[]'::jsonb);
  end if;
  if not private.username_taken(u, me) then
    return jsonb_build_object('available', true, 'reason', null, 'suggestions', '[]'::jsonb);
  end if;

  select array_agg(c) into suggestions from (
    select c from unnest(array[
      left(u, 21) || '.in',
      left(u, 21) || '_' || to_char(now(), 'YY'),
      'the.' || left(u, 20),
      left(u, 21) || '.' || (10 + floor(random() * 89))::int
    ]) c
    where c ~ '^[a-z0-9._]{3,24}$' and not private.username_taken(c, me)
    limit 3
  ) s;

  return jsonb_build_object('available', false, 'reason', 'That username is taken.', 'suggestions', to_jsonb(coalesce(suggestions, '{}')));
end $$;

-- Finding someone by username lands on their limited profile, so §2 still holds.
create or replace function public.find_by_username(username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  u text := lower(regexp_replace(trim(find_by_username.username), '^@', ''));
  p public.profiles;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into p from public.profiles x
  where x.username = u and x.onboarding_completed and not private.is_blocked(me, x.id);
  if p.id is null then return null; end if;
  return jsonb_build_object('user_id', p.id, 'username', p.username, 'initial', upper(left(p.first_name, 1)), 'is_self', p.id = me);
end $$;

-- save_answer gains the username mapping (validated + unique). The original keeps doing the rest.
alter function public.save_answer(text, jsonb) rename to save_answer_base;
alter function public.save_answer_base(text, jsonb) set schema private;
revoke all on function private.save_answer_base(text, jsonb) from public, anon, authenticated;

create or replace function public.save_answer(question_key text, value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  u text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (
    select 1 from public.onboarding_questions q
    where q.key = save_answer.question_key and q.meta->>'profile_field' = 'username'
  ) then
    if jsonb_typeof(save_answer.value) <> 'string' then raise exception 'invalid_answer'; end if;
    u := lower(regexp_replace(trim(save_answer.value #>> '{}'), '^@', ''));
    if u !~ '^[a-z0-9._]{3,24}$' then raise exception 'invalid_username'; end if;
    if private.username_taken(u, me) then raise exception 'username_taken'; end if;
    begin
      update public.profiles set username = u where id = me;
    exception when unique_violation then
      raise exception 'username_taken';
    end;
    value := to_jsonb(u);
  end if;
  perform private.save_answer_base(save_answer.question_key, save_answer.value);
end $$;

insert into public.onboarding_questions (key, position, type, prompts, options, meta) values
(
  'username', 155, 'text',
  array['Now pick a username. It''s how people find you on Circle, and it''s yours alone.'],
  '[]',
  '{"profile_field": "username", "placeholder": "username", "prefix": "@", "max_length": 24, "autocapitalize": "none", "unique": true}'
)
on conflict (key) do nothing;

-- The one serializer still decides limited vs full; username is added to the full view only.
alter function public.get_user_view(uuid) rename to get_user_view_base;
alter function public.get_user_view_base(uuid) set schema private;
revoke all on function private.get_user_view_base(uuid) from public, anon, authenticated;

create or replace function public.get_user_view(target uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb := private.get_user_view_base(target);
begin
  if v->>'view' = 'full' then
    v := v || jsonb_build_object('username', (select p.username from public.profiles p where p.id = target));
  end if;
  return v;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Check-ins: within 3 m of the venue's Circle point + nightly venue code + live photo
-- ─────────────────────────────────────────────────────────────
alter table public.venues
  add column checkin_point extensions.geography(Point, 4326),   -- entrance / bar; falls back to geog
  add column checkin_code text,
  add column checkin_code_prev text,
  add column checkin_code_rotated_at timestamptz;

create table public.checkins (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  venue_id    uuid not null references public.venues (id) on delete cascade,
  badge_id    uuid references public.badges (id) on delete set null,
  status      text not null check (status in ('pending', 'verified', 'rejected')),
  proof_path  text not null,
  distance_m  numeric(7, 2) not null,
  code_match  boolean not null,
  created_at  timestamptz not null default now()
);
create index checkins_user on public.checkins (user_id, created_at desc);
create index checkins_proof on public.checkins (proof_path);
alter table public.checkins enable row level security;
create policy "checkins: own" on public.checkins for select to authenticated using (user_id = auth.uid());

-- Codes rotate daily (printed / shown on a tablet at the bar). Yesterday's still works for 6 hours.
create or replace function private.rotate_checkin_codes()
returns void language sql security definer set search_path = public as $$
  update public.venues set
    checkin_code_prev = checkin_code,
    checkin_code = upper(left(regexp_replace(name, '[^A-Za-z]', '', 'g'), 4)) || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)),
    checkin_code_rotated_at = now()
$$;
select private.rotate_checkin_codes();
select cron.schedule('circle-rotate-checkin-codes', '30 9 * * *', $$ select private.rotate_checkin_codes() $$);

create or replace function private.highlight_category(category text)
returns text language sql immutable as $$
  select case
    when category in ('club', 'bar', 'lounge') then 'club'
    when category in ('restaurant', 'cafe') then 'dining'
    when category in ('concert_venue', 'event') then 'concert'
    else 'places' end
$$;

create or replace function private.highlight_title(cat text)
returns text language sql immutable as $$
  select case cat
    when 'club' then 'Nights out' when 'dining' then 'Dining' when 'concert' then 'Concerts'
    when 'party' then 'House parties' when 'outdoor' then 'Games' else 'Places' end
$$;

-- Venues around you to check in to. Venue coordinates are public; people's never are.
create or replace function public.checkin_places()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  loc extensions.geography;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select geog into loc from public.user_locations where user_id = me and updated_at > now() - interval '30 minutes';
  if loc is null then return '[]'::jsonb; end if;

  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.distance_m)
    from (
      select
        v.id as venue_id, v.name, coalesce(v.city, '') as area, v.category,
        round(st_distance(coalesce(v.checkin_point, v.geog), loc)::numeric, 1) as distance_m,
        private.inside_venue(v, loc) as detected,
        (select e.name from public.events e where e.venue_id = v.id and now() between e.starts_at and e.ends_at limit 1) as event_name,
        jsonb_build_object(
          'lat', st_y(coalesce(v.checkin_point, v.geog)::geometry),
          'lng', st_x(coalesce(v.checkin_point, v.geog)::geometry)
        ) as point
      from public.venues v
      where st_dwithin(v.geog, loc, 2000)
      order by st_distance(v.geog, loc)
      limit 20
    ) x
  ), '[]'::jsonb);
end $$;

-- Server-side check (service role only): distance is recomputed here; the client's number is ignored.
create or replace function public.checkin_evidence(p_venue uuid, p_lat double precision, p_lng double precision, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v public.venues;
  code text := upper(trim(coalesce(p_code, '')));
begin
  select * into v from public.venues where id = p_venue;
  if v.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'distance_m', case when p_lat is null or p_lng is null then null
      else st_distance(coalesce(v.checkin_point, v.geog), st_setsrid(st_makepoint(p_lng, p_lat), 4326)::extensions.geography) end,
    'code_match', code <> '' and (
      code = v.checkin_code
      or (code = v.checkin_code_prev and v.checkin_code_rotated_at > now() - interval '6 hours')
    ),
    'highlight', private.highlight_title(private.highlight_category(v.category))
  );
end $$;

create or replace function public.record_checkin(
  p_user uuid, p_venue uuid, p_badge uuid, p_status text, p_proof_path text, p_distance numeric, p_code_match boolean
)
returns void language sql security definer set search_path = public as $$
  insert into public.checkins (user_id, venue_id, badge_id, status, proof_path, distance_m, code_match)
  values (p_user, p_venue, p_badge, p_status, p_proof_path, p_distance, p_code_match)
$$;

-- Highlights nobody curates: check-in photos grouped by kind of place. Self or Circle only.
create or replace function public.highlights(user_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  uid uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  uid := case when highlights.user_id = 'me' then me else highlights.user_id::uuid end;
  if uid <> me and not private.is_connected(me, uid) then return '[]'::jsonb; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', uid::text || ':' || g.cat,
      'title', private.highlight_title(g.cat),
      'icon', case g.cat when 'club' then 'music' when 'dining' then 'dining' when 'concert' then 'stage' else 'star' end,
      'cover', g.items->0->>'image',
      'items', g.items
    ) order by g.latest desc)
    from (
      select
        private.highlight_category(v.category) as cat,
        max(c.created_at) as latest,
        jsonb_agg(jsonb_build_object('id', c.id, 'image', c.proof_path, 'place', v.name, 'created_at', c.created_at)
          order by c.created_at desc) as items
      from public.checkins c join public.venues v on v.id = c.venue_id
      where c.user_id = uid and (c.status = 'verified' or (uid = me and c.status = 'pending'))
      group by 1
    ) g
  ), '[]'::jsonb);
end $$;

-- Check-in photos are readable by the owner (existing policy) and, once verified, by their Circle
create or replace function private.can_see_checkin_photo(path text, viewer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.checkins c
    where c.proof_path = path and c.status = 'verified' and private.is_connected(viewer, c.user_id)
  )
$$;
grant execute on function private.can_see_checkin_photo(text, uuid) to authenticated;

create policy "badge-proofs: circle reads check-in photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'badge-proofs' and private.can_see_checkin_photo(name, auth.uid()));

-- ─────────────────────────────────────────────────────────────
-- Vlogs: public to everyone on Circle (publishing one is opting in).
-- Creator cards show first name + @username, never photos or full name.
-- ─────────────────────────────────────────────────────────────
create table public.vlogs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 80),
  description        text not null default '' check (char_length(description) <= 500),
  category           text not null check (category in ('Nightlife', 'Concerts', 'Food', 'Travel', 'House parties', 'Sports')),
  video_path         text not null,
  thumbnail_path     text,
  duration_s         numeric(7, 2) not null default 0,
  tagged_kind        text check (tagged_kind in ('event', 'venue')),
  tagged_id          text,
  tagged_title       text,
  sponsored          boolean not null default false,
  views              int not null default 0,
  -- TODO(moderation): default to 'pending' once video moderation is live
  moderation_status  text not null default 'approved' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at         timestamptz not null default now()
);
create index vlogs_feed on public.vlogs (created_at desc) where moderation_status = 'approved';
create index vlogs_user on public.vlogs (user_id, created_at desc);

create table public.vlog_likes (
  vlog_id     uuid not null references public.vlogs (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (vlog_id, user_id)
);

create table public.vlog_comments (
  id          uuid primary key default gen_random_uuid(),
  vlog_id     uuid not null references public.vlogs (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index vlog_comments_vlog on public.vlog_comments (vlog_id, created_at);

alter table public.vlogs enable row level security;
alter table public.vlog_likes enable row level security;
alter table public.vlog_comments enable row level security;
-- All access goes through the functions below.

create or replace function private.vlog_json(v public.vlogs, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', v.id,
    'title', v.title,
    'description', v.description,
    'creator', jsonb_build_object(
      'id', p.id, 'name', p.first_name, 'username', coalesce(p.username, ''), 'photo', null,
      'verified', false, 'followers', 0
    ),
    'thumbnail', coalesce(v.thumbnail_path, ''),
    'video', v.video_path,
    'duration_s', v.duration_s,
    'views', v.views,
    'likes', (select count(*) from public.vlog_likes l where l.vlog_id = v.id),
    'liked', exists (select 1 from public.vlog_likes l where l.vlog_id = v.id and l.user_id = viewer),
    'comment_count', (select count(*) from public.vlog_comments c where c.vlog_id = v.id),
    'created_at', v.created_at,
    'category', v.category,
    'tagged', case when v.tagged_kind is null then null
      else jsonb_build_object('kind', v.tagged_kind, 'id', v.tagged_id, 'title', v.tagged_title) end,
    'sponsored', v.sponsored,
    'is_mine', v.user_id = viewer
  )
  from public.profiles p where p.id = v.user_id
$$;

create or replace function private.can_see_vlog(v public.vlogs, viewer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (v.moderation_status = 'approved' or v.user_id = viewer) and not private.is_blocked(viewer, v.user_id)
$$;

create or replace function public.vlog_feed(category text default 'All')
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.vlog_json(s.v, auth.uid()) order by (s.v).created_at desc), '[]'::jsonb)
  from (
    select v from public.vlogs v
    where private.can_see_vlog(v, auth.uid())
      and (vlog_feed.category = 'All' or v.category = vlog_feed.category)
    order by v.created_at desc
    limit 60
  ) s
$$;

create or replace function public.user_vlogs(user_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.vlog_json(v, auth.uid()) order by v.created_at desc), '[]'::jsonb)
  from public.vlogs v
  where v.user_id = case when user_vlogs.user_id = 'me' then auth.uid() else user_vlogs.user_id::uuid end
    and private.can_see_vlog(v, auth.uid())
$$;

-- Opening a vlog counts a view
create or replace function public.vlog_detail(id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.vlogs;
begin
  select * into v from public.vlogs x where x.id = vlog_detail.id;
  if v.id is null or not private.can_see_vlog(v, auth.uid()) then raise exception 'not_found'; end if;
  if v.user_id <> auth.uid() then
    update public.vlogs set views = views + 1 where vlogs.id = v.id returning * into v;
  end if;
  return private.vlog_json(v, auth.uid());
end $$;

create or replace function public.toggle_vlog_like(id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v public.vlogs;
begin
  select * into v from public.vlogs x where x.id = toggle_vlog_like.id;
  if v.id is null or not private.can_see_vlog(v, me) then raise exception 'not_found'; end if;
  delete from public.vlog_likes l where l.vlog_id = v.id and l.user_id = me;
  if found then return false; end if;
  insert into public.vlog_likes (vlog_id, user_id) values (v.id, me);
  return true;
end $$;

create or replace function public.vlog_comments(id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', p.first_name, 'photo', null, 'body', c.body, 'created_at', c.created_at
  ) order by c.created_at), '[]'::jsonb)
  from public.vlog_comments c
  join public.profiles p on p.id = c.user_id
  join public.vlogs v on v.id = c.vlog_id
  where c.vlog_id = vlog_comments.id
    and private.can_see_vlog(v, auth.uid())
    and not private.is_blocked(auth.uid(), c.user_id)
$$;

create or replace function public.add_vlog_comment(id uuid, body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v public.vlogs;
  c public.vlog_comments;
begin
  select * into v from public.vlogs x where x.id = add_vlog_comment.id;
  if v.id is null or not private.can_see_vlog(v, me) then raise exception 'not_found'; end if;
  if (select count(*) from public.vlog_comments x where x.user_id = me and x.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;
  insert into public.vlog_comments (vlog_id, user_id, body) values (v.id, me, trim(add_vlog_comment.body)) returning * into c;
  return jsonb_build_object(
    'id', c.id, 'name', (select first_name from public.profiles where profiles.id = me), 'photo', null,
    'body', c.body, 'created_at', c.created_at
  );
end $$;

create or replace function public.create_vlog(
  title text, description text, category text, video_path text, thumbnail_path text, duration_s numeric, tagged jsonb
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not create_vlog.video_path like me::text || '/%'
     or (create_vlog.thumbnail_path is not null and not create_vlog.thumbnail_path like me::text || '/%') then
    raise exception 'invalid_media';
  end if;
  if (select count(*) from public.vlogs x where x.user_id = me and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  insert into public.vlogs (user_id, title, description, category, video_path, thumbnail_path, duration_s,
                            tagged_kind, tagged_id, tagged_title)
  values (me, trim(create_vlog.title), trim(coalesce(create_vlog.description, '')), create_vlog.category,
          create_vlog.video_path, create_vlog.thumbnail_path, coalesce(create_vlog.duration_s, 0),
          create_vlog.tagged->>'kind', create_vlog.tagged->>'id', create_vlog.tagged->>'title')
  returning id into new_id;
  return new_id;
end $$;

-- Vlog files live in a public bucket (they're public content); uploads only into your own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vlogs', 'vlogs', true, 524288000, array['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

create policy "vlogs: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vlogs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "vlogs: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vlogs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────
-- Privileges
-- ─────────────────────────────────────────────────────────────
revoke all on function private.username_taken(text, uuid) from public, anon, authenticated;
revoke all on function private.rotate_checkin_codes() from public, anon, authenticated;

do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'check_username', 'find_by_username', 'save_answer', 'get_user_view',
        'checkin_places', 'checkin_evidence', 'record_checkin', 'highlights',
        'vlog_feed', 'user_vlogs', 'vlog_detail', 'toggle_vlog_like', 'vlog_comments', 'add_vlog_comment', 'create_vlog'
      )
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    if fn.proname in ('checkin_evidence', 'record_checkin') then
      execute format('revoke all on function %s from authenticated', fn.sig);
      execute format('grant execute on function %s to service_role', fn.sig);
    else
      execute format('grant execute on function %s to authenticated', fn.sig);
    end if;
  end loop;
end $$;
