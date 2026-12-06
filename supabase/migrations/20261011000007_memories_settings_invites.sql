-- Memories (private moments grouped into mini vlogs), montage vlogs, Settings, and house-party
-- invites (photos, host note, place, links, RSVP, shared album, a public invite page).

-- ─────────────────────────────────────────────────────────────
-- Settings: one JSON document per person, merged over defaults
-- ─────────────────────────────────────────────────────────────
create table public.user_settings (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  prefs       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
alter table public.user_settings enable row level security;

create or replace function private.settings_defaults()
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'requests_from', 'everyone', 'comments_from', 'everyone', 'live_comments_from', 'everyone',
    'screenshot_alerts', true, 'hide_vibe', false, 'save_moments', true, 'auto_memories', true,
    'auto_checkin', false,
    'notify', jsonb_build_object('requests', true, 'messages', true, 'snaps', true, 'live', true, 'parties', true, 'fomo', true, 'memories', true),
    'pause_all_until', null, 'autoplay', 'always', 'upload_hd', true, 'save_to_phone', false,
    'language', 'en', 'translate_chats', false, 'two_step', false, 'has_password', false
  )
$$;

create or replace function private.settings_of(uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select d || coalesce(s.prefs, '{}'::jsonb)
         || jsonb_build_object('notify', (d->'notify') || coalesce(s.prefs->'notify', '{}'::jsonb))
  from (select private.settings_defaults() as d) x
  left join public.user_settings s on s.user_id = uid
$$;

create or replace function public.get_settings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return private.settings_of(auth.uid());
end $$;

create or replace function public.update_settings(patch jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  allowed text[] := array['requests_from', 'comments_from', 'live_comments_from', 'screenshot_alerts', 'hide_vibe',
    'save_moments', 'auto_memories', 'auto_checkin', 'notify', 'pause_all_until', 'autoplay', 'upload_hd',
    'save_to_phone', 'language', 'translate_chats', 'two_step', 'has_password'];
  clean jsonb;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into clean
  from jsonb_each(coalesce(update_settings.patch, '{}'::jsonb)) as e(k, v)
  where k = any(allowed);

  insert into public.user_settings (user_id, prefs) values (me, clean)
  on conflict (user_id) do update set
    prefs = public.user_settings.prefs || excluded.prefs
            || jsonb_build_object('notify', coalesce(public.user_settings.prefs->'notify', '{}'::jsonb) || coalesce(excluded.prefs->'notify', '{}'::jsonb)),
    updated_at = now();
  return private.settings_of(me);
end $$;

-- Where you're logged in (Supabase Auth sessions)
create or replace function public.login_sessions()
returns jsonb language sql stable security definer set search_path = public, auth as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'device', coalesce(nullif(split_part(s.user_agent, '(', 1), ''), 'Unknown device'),
    'place', coalesce(host(s.ip), ''),
    'last_active', coalesce(s.refreshed_at, s.updated_at, s.created_at),
    'current', s.id::text = (auth.jwt()->>'session_id')
  ) order by coalesce(s.refreshed_at, s.updated_at, s.created_at) desc), '[]'::jsonb)
  from auth.sessions s
  where s.user_id = auth.uid()
$$;

-- Time on Circle: the app logs minutes in the foreground once a minute
create table public.usage_days (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      date not null default current_date,
  minutes  int not null default 0,
  primary key (user_id, day)
);
alter table public.usage_days enable row level security;

create or replace function public.log_usage(minutes int)
returns void language sql security definer set search_path = public as $$
  insert into public.usage_days (user_id, day, minutes) values (auth.uid(), current_date, least(greatest(log_usage.minutes, 0), 60))
  on conflict (user_id, day) do update set minutes = least(public.usage_days.minutes + excluded.minutes, 1440)
$$;

create or replace function public.activity_summary()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'minutes', (
      select jsonb_agg(jsonb_build_object('day', to_char(d, 'Dy'), 'value', coalesce(u.minutes, 0)) order by d)
      from generate_series(current_date - 6, current_date, interval '1 day') d
      left join public.usage_days u on u.user_id = auth.uid() and u.day = d::date
    ),
    'checkins', (select count(*) from public.checkins c where c.user_id = auth.uid() and c.created_at > now() - interval '30 days'),
    'vlogs_watched', 0,
    'comments', (select count(*) from public.vlog_comments c where c.user_id = auth.uid() and c.created_at > now() - interval '30 days'),
    'requests_sent', (select count(*) from public.requests r where r.from_user = auth.uid() and r.created_at > now() - interval '30 days')
  )
$$;

-- ─────────────────────────────────────────────────────────────
-- Moments & Memories (private). Grouping and signed URLs happen in the `memories` Edge Function.
-- ─────────────────────────────────────────────────────────────
create table public.moments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('checkin', 'snap', 'photo', 'clip')),
  bucket      text not null check (bucket in ('memories', 'badge-proofs')),
  media_path  text not null,
  poster_path text,
  duration_s  numeric(6, 2),
  place       text not null default '',
  area        text,
  city        text,
  taken_at    timestamptz not null default now(),
  verified    boolean not null default false,
  checkin_id  uuid unique references public.checkins (id) on delete cascade
);
create index moments_user on public.moments (user_id, taken_at desc);
alter table public.moments enable row level security;
create policy "moments: own" on public.moments for select to authenticated using (user_id = auth.uid());

-- Your names for memories, and which ones you've added to Vlogs
create table public.memory_meta (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  memory_id  text not null,
  title      text check (char_length(title) <= 60),
  vlog_id    uuid references public.vlogs (id) on delete set null,
  primary key (user_id, memory_id)
);
alter table public.memory_meta enable row level security;
create policy "memory_meta: own" on public.memory_meta for select to authenticated using (user_id = auth.uid());

-- Every check-in photo becomes a moment (if the person keeps "Save to Memories" on)
create or replace function private.checkin_to_moment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce((private.settings_of(new.user_id)->>'save_moments')::boolean, true) then
    insert into public.moments (user_id, kind, bucket, media_path, place, city, taken_at, verified, checkin_id)
    select new.user_id, 'checkin', 'badge-proofs', new.proof_path, v.name, v.city, new.created_at, new.status = 'verified', new.id
    from public.venues v where v.id = new.venue_id
    on conflict (checkin_id) do update set verified = excluded.verified;
  end if;
  return new;
end $$;
create trigger checkins_to_moments after insert or update of status on public.checkins
  for each row execute function private.checkin_to_moment();

create or replace function public.save_moment(path text, media_type text, place text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m public.moments;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not coalesce((private.settings_of(me)->>'save_moments')::boolean, true) then return null; end if;
  if save_moment.path not like me::text || '/%' then raise exception 'invalid_media'; end if;
  insert into public.moments (user_id, kind, bucket, media_path, duration_s, place, city)
  values (
    me,
    case when save_moment.media_type = 'video' then 'clip' else 'photo' end,
    'memories',
    save_moment.path,
    case when save_moment.media_type = 'video' then 5 end,
    coalesce(save_moment.place, (select v.name from public.venue_presence vp join public.venues v on v.id = vp.venue_id
                                 where vp.user_id = me and vp.status = 'here' order by vp.last_seen_at desc limit 1), ''),
    (select p.city from public.profiles p where p.id = me)
  )
  returning * into m;
  return jsonb_build_object('id', m.id);
end $$;

create or replace function public.rename_memory(id text, title text)
returns boolean language sql security definer set search_path = public as $$
  insert into public.memory_meta (user_id, memory_id, title) values (auth.uid(), rename_memory.id, trim(rename_memory.title))
  on conflict (user_id, memory_id) do update set title = excluded.title
  returning true
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('memories', 'memories', false, 104857600, array['image/jpeg', 'image/png', 'image/heic', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

create policy "memories: owner" on storage.objects
  for all to authenticated
  using (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────
-- Montage vlogs (made from photos and clips)
-- ─────────────────────────────────────────────────────────────
alter table public.vlogs add column montage jsonb;
alter table public.vlogs alter column video_path drop not null;
alter table public.vlogs add constraint vlogs_has_media check (video_path is not null or montage is not null);

-- Creators show as their first letter until you're connected (same rule as Nearby)
create or replace function private.vlog_json(v public.vlogs, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', v.id,
    'title', v.title,
    'description', v.description,
    'creator', case when v.user_id = viewer or private.is_connected(viewer, v.user_id)
      then jsonb_build_object('id', p.id, 'name', p.first_name, 'username', p.username, 'photo', null,
                              'connected', true, 'verified', false, 'followers', 0)
      else jsonb_build_object('id', p.id, 'name', upper(left(p.first_name, 1)) || '.', 'username', null, 'photo', null,
                              'connected', false, 'verified', false, 'followers', 0)
    end,
    'thumbnail', coalesce(v.thumbnail_path, ''),
    'video', coalesce(v.video_path, ''),
    'montage', v.montage,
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

-- Comments: first letter unless connected
create or replace function public.vlog_comments(id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'name', case when c.user_id = auth.uid() or private.is_connected(auth.uid(), c.user_id) then p.first_name else upper(left(p.first_name, 1)) || '.' end,
    'is_initial', not (c.user_id = auth.uid() or private.is_connected(auth.uid(), c.user_id)),
    'photo', null, 'body', c.body, 'created_at', c.created_at
  ) order by c.created_at), '[]'::jsonb)
  from public.vlog_comments c
  join public.profiles p on p.id = c.user_id
  join public.vlogs v on v.id = c.vlog_id
  where c.vlog_id = vlog_comments.id
    and private.can_see_vlog(v, auth.uid())
    and not private.is_blocked(auth.uid(), c.user_id)
$$;

create or replace function public.create_montage_vlog(title text, description text, category text, clips jsonb, tagged jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n int := jsonb_array_length(coalesce(create_montage_vlog.clips, '[]'::jsonb));
  clean jsonb;
  thumb text;
  total numeric;
  new_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if n < 2 or n > 20 then raise exception 'need_two_clips'; end if;
  if exists (
    select 1 from jsonb_array_elements(create_montage_vlog.clips) c
    where not (c->>'path') like me::text || '/%'
       or (c->>'poster' is not null and not (c->>'poster') like me::text || '/%')
  ) then raise exception 'invalid_media'; end if;

  select jsonb_agg(jsonb_build_object(
           'id', 'c' || (i - 1),
           'type', case when c->>'type' = 'video' then 'video' else 'photo' end,
           'uri', c->>'path',
           'poster', c->>'poster',
           'duration_s', case when c->>'type' = 'video' then least(coalesce((c->>'duration_s')::numeric, 5), 15) else 2.8 end,
           'caption', left(c->>'caption', 60)
         ) order by i),
         sum(case when c->>'type' = 'video' then least(coalesce((c->>'duration_s')::numeric, 5), 15) else 2.8 end)
  into clean, total
  from jsonb_array_elements(create_montage_vlog.clips) with ordinality as e(c, i);

  thumb := coalesce(clean->0->>'poster', case when clean->0->>'type' = 'photo' then clean->0->>'uri' end);

  insert into public.vlogs (user_id, title, description, category, video_path, thumbnail_path, duration_s,
                            tagged_kind, tagged_id, tagged_title, montage)
  values (me, coalesce(nullif(trim(create_montage_vlog.title), ''), 'A day to remember'), trim(coalesce(create_montage_vlog.description, '')),
          create_montage_vlog.category, null, thumb, round(total + 3),
          create_montage_vlog.tagged->>'kind', create_montage_vlog.tagged->>'id', create_montage_vlog.tagged->>'title', clean)
  returning id into new_id;
  return new_id;
end $$;

-- ─────────────────────────────────────────────────────────────
-- House parties: invites with photos, host note, place, links, RSVP and a shared album
-- ─────────────────────────────────────────────────────────────
create table public.house_parties (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 60),
  host_note   text not null default '' check (char_length(host_note) <= 500),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  area        text not null check (char_length(area) between 1 and 60),
  city        text,
  place_name  text,
  address     text,
  geog        extensions.geography(Point, 4326),
  capacity    int not null check (capacity between 2 and 500),
  entry       int not null default 0 check (entry >= 0),
  byob        boolean not null default true,
  approval    boolean not null default true,
  vibe        text[] not null default '{}',
  links       jsonb not null default '[]'::jsonb,
  photos      text[] not null check (array_length(photos, 1) between 1 and 6),
  created_at  timestamptz not null default now()
);
create index house_parties_starts on public.house_parties (starts_at);

create table public.party_rsvps (
  party_id    uuid not null references public.house_parties (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  status      text not null check (status in ('requested', 'going', 'maybe', 'not_going')),
  updated_at  timestamptz not null default now(),
  primary key (party_id, user_id)
);

create table public.party_album (
  id          uuid primary key default gen_random_uuid(),
  party_id    uuid not null references public.house_parties (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  path        text not null,
  created_at  timestamptz not null default now()
);

alter table public.house_parties enable row level security;
alter table public.party_rsvps enable row level security;
alter table public.party_album enable row level security;
-- Everything goes through the functions below.

create or replace function private.party_status(party uuid, uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when uid is null then 'none'
    when exists (select 1 from public.house_parties h where h.id = party and h.host_id = uid) then 'host'
    else coalesce((select r.status from public.party_rsvps r where r.party_id = party and r.user_id = uid), 'none')
  end
$$;

create or replace function private.can_see_album(party uuid, uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.party_status(party, uid) in ('host', 'going')
$$;
grant execute on function private.can_see_album(uuid, uuid) to authenticated;

/**
 * The invite, as the viewer may see it. Works signed out (the public link): first names only,
 * the neighbourhood instead of the door, no album.
 */
create or replace function public.party_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  h public.house_parties;
  host public.profiles;
  st text;
  exact boolean;
begin
  select * into h from public.house_parties x where x.id = party_detail.id;
  if h.id is null or (me is not null and private.is_blocked(me, h.host_id)) then raise exception 'not_found'; end if;
  select * into host from public.profiles p where p.id = h.host_id;
  st := private.party_status(h.id, me);
  exact := st in ('host', 'going');

  return jsonb_build_object(
    'id', h.id,
    'title', h.title,
    'host', jsonb_build_object(
      'id', host.id, 'name', host.first_name, 'photo', null,
      'username', case when me is not null and (me = host.id or private.is_connected(me, host.id)) then host.username else '' end
    ),
    'photos', to_jsonb(h.photos),
    'image', h.photos[1],
    'host_note', h.host_note,
    'about', h.host_note,
    'place', case when h.geog is null then null when exact then jsonb_build_object(
        'name', coalesce(h.place_name, h.area), 'address', coalesce(h.address, h.area),
        'lat', st_y(h.geog::geometry), 'lng', st_x(h.geog::geometry), 'exact', true)
      else jsonb_build_object(
        'name', h.area, 'address', h.area || coalesce(', ' || h.city, ''),
        'lat', round(st_y(h.geog::geometry)::numeric, 2), 'lng', round(st_x(h.geog::geometry)::numeric, 2), 'exact', false)
    end,
    'links', h.links,
    'area', h.area,
    'city', coalesce(h.city, ''),
    'starts_at', h.starts_at,
    'ends_at', h.ends_at,
    'capacity', h.capacity,
    'going', 1 + (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'going'),
    'maybe', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'maybe'),
    'vibe', to_jsonb(h.vibe),
    'entry', h.entry,
    'byob', h.byob,
    'approval', h.approval,
    'faces', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', case when me is not null and private.is_connected(me, p.id) then p.first_name else upper(left(p.first_name, 1)) end,
        'photo', null))
      from (select r.user_id from public.party_rsvps r where r.party_id = h.id and r.status = 'going' order by r.updated_at limit 5) g
      join public.profiles p on p.id = g.user_id
    ), '[]'::jsonb),
    'album', case when exact then coalesce((
      select jsonb_agg(a.path order by a.created_at desc) from public.party_album a where a.party_id = h.id
    ), '[]'::jsonb) else '[]'::jsonb end,
    'hosted_by_me', st = 'host',
    'my_status', case when st = 'host' then 'going' else st end
  );
end $$;

create or replace function public.rsvp_party(id uuid, status text)
returns text language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  h public.house_parties;
  nxt text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into h from public.house_parties x where x.id = rsvp_party.id;
  if h.id is null or private.is_blocked(me, h.host_id) then raise exception 'not_found'; end if;
  if h.host_id = me then raise exception 'host_cannot_rsvp'; end if;
  if rsvp_party.status not in ('going', 'maybe', 'not_going') then raise exception 'invalid_status'; end if;
  nxt := case when rsvp_party.status = 'going' and h.approval
               and coalesce((select r.status from public.party_rsvps r where r.party_id = h.id and r.user_id = me), '') <> 'going'
               then 'requested' else rsvp_party.status end;
  if nxt = 'going' and (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'going') + 1 >= h.capacity then
    raise exception 'party_full';
  end if;
  insert into public.party_rsvps (party_id, user_id, status) values (h.id, me, nxt)
  on conflict (party_id, user_id) do update set status = excluded.status, updated_at = now();
  return nxt;
end $$;

-- Host: approve or turn down a request
create or replace function public.respond_party_request(party uuid, guest uuid, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.house_parties h where h.id = party and h.host_id = auth.uid()) then raise exception 'not_host'; end if;
  update public.party_rsvps set status = case when accept then 'going' else 'not_going' end, updated_at = now()
  where party_id = party and user_id = guest and status = 'requested';
end $$;

create or replace function public.add_party_photos(id uuid, paths text[])
returns int language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not private.can_see_album(add_party_photos.id, me) then raise exception 'not_going'; end if;
  if exists (select 1 from unnest(add_party_photos.paths) p where p not like add_party_photos.id::text || '/' || me::text || '/%') then
    raise exception 'invalid_media';
  end if;
  insert into public.party_album (party_id, user_id, path) select add_party_photos.id, me, p from unnest(add_party_photos.paths) p;
  return coalesce(array_length(add_party_photos.paths, 1), 0);
end $$;

create or replace function public.create_house_party(
  title text, host_note text, starts_at timestamptz, ends_at timestamptz, area text, place jsonb, links jsonb,
  capacity int, entry int, byob boolean, approval boolean, vibe text[], photos text[]
)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from unnest(create_house_party.photos) p where p not like me::text || '/covers/%') then raise exception 'invalid_media'; end if;
  if create_house_party.starts_at < now() - interval '1 hour' then raise exception 'in_the_past'; end if;
  if (select count(*) from public.house_parties h where h.host_id = me and h.created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate_limited';
  end if;

  insert into public.house_parties (host_id, title, host_note, starts_at, ends_at, area, city, place_name, address, geog,
                                    capacity, entry, byob, approval, vibe, links, photos)
  values (
    me, trim(create_house_party.title), trim(coalesce(create_house_party.host_note, '')), create_house_party.starts_at, create_house_party.ends_at,
    trim(create_house_party.area), (select p.city from public.profiles p where p.id = me),
    create_house_party.place->>'name', create_house_party.place->>'address',
    case when create_house_party.place ? 'lat' then
      st_setsrid(st_makepoint((create_house_party.place->>'lng')::float8, (create_house_party.place->>'lat')::float8), 4326)::extensions.geography end,
    create_house_party.capacity, create_house_party.entry, create_house_party.byob, create_house_party.approval,
    coalesce(create_house_party.vibe, '{}'),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gen_random_uuid(),
        'title', coalesce(nullif(trim(l->>'title'), ''), split_part(regexp_replace(l->>'url', '^https?://', ''), '/', 1)),
        'url', l->>'url',
        'kind', case when l->>'url' ~ 'spotify\.com' then 'spotify' when l->>'url' ~ 'youtu\.?be' then 'youtube'
                     when l->>'url' ~ 'instagram\.com' then 'instagram' when l->>'url' ~ 'maps\.|goo\.gl/maps' then 'maps' else 'link' end))
      from jsonb_array_elements(coalesce(create_house_party.links, '[]'::jsonb)) l
      where l->>'url' ~ '^https?://'
    ), '[]'::jsonb),
    create_house_party.photos
  )
  returning id into new_id;
  return public.party_detail(new_id);
end $$;

-- Covers are public (they're on the invite page); the album is guests-only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('party-media', 'party-media', true, 15728640, array['image/jpeg', 'image/png', 'image/heic', 'image/webp']),
  ('party-album', 'party-album', false, 15728640, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create policy "party-media: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'party-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "party-media: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'party-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- party-album/<party id>/<user id>/<file>
create policy "party-album: guests write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'party-album'
    and (storage.foldername(name))[2] = auth.uid()::text
    and private.can_see_album(((storage.foldername(name))[1])::uuid, auth.uid())
  );
create policy "party-album: guests read" on storage.objects
  for select to authenticated
  using (bucket_id = 'party-album' and private.can_see_album(((storage.foldername(name))[1])::uuid, auth.uid()));

-- ─────────────────────────────────────────────────────────────
-- Privileges
-- ─────────────────────────────────────────────────────────────
revoke all on function private.settings_of(uuid) from public, anon, authenticated;
revoke all on function private.checkin_to_moment() from public, anon, authenticated;

do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'get_settings', 'update_settings', 'login_sessions', 'log_usage', 'activity_summary',
        'save_moment', 'rename_memory', 'create_montage_vlog', 'vlog_comments',
        'party_detail', 'rsvp_party', 'respond_party_request', 'add_party_photos', 'create_house_party'
      )
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    execute format('grant execute on function %s to authenticated', fn.sig);
    if fn.proname = 'party_detail' then
      -- The public invite page works signed out
      execute format('grant execute on function %s to anon', fn.sig);
    end if;
  end loop;
end $$;

-- The memories Edge Function reads settings with the service role
create or replace function public.get_settings_for(uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select private.settings_of(uid)
$$;
revoke all on function public.get_settings_for(uuid) from public, anon, authenticated;
grant execute on function public.get_settings_for(uuid) to service_role;
