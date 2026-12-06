-- Real backend for everything that used to run on sample data in the app:
-- notifications (bell, banners, counts), plans, house-party invites, icebreakers, memes, campus
-- (colleges from the public Hipo university list), Circle Presents nights, live streams and
-- real-time multiplayer games. Explore's places, events, artists and movies come from live APIs
-- (server/api.js); house parties come from here.
-- Nothing here is seeded with made-up content: tables start empty and fill with what people do.

-- ═════════════════════════════════════════════════════════════
-- Shared helpers
-- ═════════════════════════════════════════════════════════════

-- How someone appears on a list before you're connected: initial, age, badges, vibe (§2)
create or replace function private.person_card(viewer uuid, uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user_id', p.id,
    'initial', upper(left(p.first_name, 1)),
    'first_name', case when viewer = p.id or private.is_connected(viewer, p.id) then p.first_name end,
    'photo', private.first_photo(p.id),
    'age', private.age_of(p.dob),
    'compatibility', case when viewer = p.id then 100 else private.compatibility(viewer, p.id) end,
    'badges', private.badges_json(p.id, 3),
    'connected', private.is_connected(viewer, p.id)
  )
  from public.profiles p where p.id = uid
$$;

-- A name as the viewer may see it: first name once connected (or yourself), otherwise the initial
create or replace function private.display_name(viewer uuid, uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when viewer = p.id or private.is_connected(viewer, p.id) then p.first_name else upper(left(p.first_name, 1)) end
  from public.profiles p where p.id = uid
$$;

create or replace function private.author_json(viewer uuid, uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', uid,
    'name', private.display_name(viewer, uid),
    'photo', case when viewer = uid or private.is_connected(viewer, uid) then private.first_photo(uid) end,
    'is_me', viewer = uid
  )
$$;

create or replace function private.short_code()
returns text language sql volatile as $$
  select upper(substr(translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/=0O1I', 'XYZ'), 1, 6))
$$;

-- ═════════════════════════════════════════════════════════════
-- Notifications: bell list + in-app banners (Realtime) + push
-- ═════════════════════════════════════════════════════════════
alter table public.app_notifications
  add column if not exists kind text not null default 'general',
  -- false when the source row already sends its own push (requests have their own trigger)
  add column if not exists push boolean not null default true;

drop trigger if exists app_notifications_push on public.app_notifications;
create trigger app_notifications_push after insert on public.app_notifications
  for each row when (new.push) execute function private.push_on_change();

-- Replaces the 5-argument version from migration 0008 (same calls still work through the defaults)
drop function if exists private.notify(uuid, text, text, text, text);
create or replace function private.notify(uid uuid, title text, body text, href text, image text default null, kind text default 'general', push boolean default true)
returns void language sql security definer set search_path = public as $$
  -- Settings → Notifications: "pause all" and the per-type switches
  insert into public.app_notifications (user_id, title, body, href, image, kind, push)
  select uid, title, body, href, image, kind, push
  where not exists (
    select 1 from public.user_settings s
    where s.user_id = uid and (
      coalesce((s.prefs->>'pause_all_until')::timestamptz > now(), false)
      or coalesce((s.prefs->'notify'->>(case kind when 'request' then 'requests' when 'accept' then 'requests'
                                                when 'party' then 'parties' when 'live' then 'live' else 'fomo' end))::boolean, true) = false
    )
  )
$$;

-- Requests: anonymous until accepted (§2); the accept names the person
create or replace function private.notify_on_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'INSERT' and new.status = 'pending' then
    perform private.notify(new.to_user, 'New request', 'Someone nearby wants to link up.', '/home?tab=requests', null, 'request', false);
  elsif TG_OP = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
    perform private.notify(new.from_user,
      (select first_name from public.profiles where id = new.to_user) || ' accepted',
      'You''re in each other''s Circle now. Say hi.',
      '/user/' || new.to_user, null, 'accept', false);
  end if;
  return new;
end $$;

drop trigger if exists requests_notify on public.requests;
create trigger requests_notify after insert or update of status on public.requests
  for each row execute function private.notify_on_request();

-- What the badges show: unread alerts, unread messages, pending requests
create or replace function public.badge_counts()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'alerts', (select count(*) from public.app_notifications n where n.user_id = auth.uid() and n.read_at is null),
    'messages', (
      select count(*) from public.messages m
      join public.conversations c on c.id = m.conversation_id
      join public.connections k on k.id = c.connection_id
      where auth.uid() in (k.user_a, k.user_b) and m.sender_id <> auth.uid() and m.read_at is null
    ),
    'requests', (
      select count(*) from public.requests r
      where r.to_user = auth.uid() and r.status = 'pending' and r.created_at > now() - interval '7 days'
        and not private.is_blocked(auth.uid(), r.from_user)
    )
  )
$$;

create or replace function public.notifications()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'title', n.title, 'body', n.body, 'image', n.image, 'href', n.href, 'kind', n.kind,
    'created_at', n.created_at, 'read', n.read_at is not null
  ) order by n.created_at desc), '[]'::jsonb)
  from (select * from public.app_notifications where user_id = auth.uid() order by created_at desc limit 100) n
$$;

-- Banners arrive over Realtime; RLS ("own") keeps each person to their own rows
do $$ begin
  alter publication supabase_realtime add table public.app_notifications;
exception when duplicate_object then null; end $$;

-- ═════════════════════════════════════════════════════════════
-- Places: the database row behind a place (check-ins, who's here)
-- ═════════════════════════════════════════════════════════════
create or replace function public.venue_basics(id uuid)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'id', v.id, 'place_provider_id', v.place_provider_id, 'name', v.name, 'category', v.category,
    'address', v.address, 'city', v.city, 'lat', st_y(v.geog::geometry), 'lng', st_x(v.geog::geometry)
  )
  from public.venues v where v.id = venue_basics.id
$$;

-- ═════════════════════════════════════════════════════════════
-- Plans (Explore bookings). Live places and events are booked on their own sites,
-- so a plan records what you're doing; host-a-night requests go to the Circle team.
-- ═════════════════════════════════════════════════════════════
create table public.plans (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('club', 'event', 'dining', 'outdoor', 'celebration', 'party', 'host_club', 'artist')),
  ref_id        text not null,
  title         text not null check (char_length(title) between 1 and 120),
  subtitle      text not null default '',
  image         text not null default '',
  starts_at     timestamptz not null,
  guests        int not null default 1 check (guests between 1 and 100),
  package_name  text not null default '',
  total         int not null default 0,
  code          text not null default private.short_code(),
  status        text not null default 'planned' check (status in ('planned', 'requested', 'confirmed', 'cancelled')),
  details       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index plans_user on public.plans (user_id, starts_at);
alter table public.plans enable row level security;

create or replace function private.plan_json(b public.plans)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', b.id, 'kind', b.kind, 'ref_id', b.ref_id, 'title', b.title, 'subtitle', b.subtitle, 'image', b.image,
    'when', b.starts_at, 'guests', b.guests, 'package_name', b.package_name, 'total', b.total, 'discount', 0,
    'code', b.code, 'status', b.status, 'created_at', b.created_at
  )
$$;

create or replace function public.my_bookings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.plan_json(b) order by b.starts_at), '[]'::jsonb)
  from public.plans b
  where b.user_id = auth.uid() and b.status <> 'cancelled' and b.starts_at > now() - interval '12 hours'
$$;

create or replace function public.booking_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  b public.plans;
begin
  select * into b from public.plans x where x.id = booking_detail.id and x.user_id = auth.uid();
  if b.id is null then raise exception 'not_found'; end if;
  return private.plan_json(b);
end $$;

create or replace function public.create_booking(
  kind text, ref_id text, when_at timestamptz, guests int, title text,
  subtitle text default '', image text default '', slot text default null, package_id text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b public.plans;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if (select count(*) from public.plans x where x.user_id = me and x.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into public.plans (user_id, kind, ref_id, title, subtitle, image, starts_at, guests, details)
  values (me, create_booking.kind, create_booking.ref_id, left(trim(create_booking.title), 120), left(coalesce(create_booking.subtitle, ''), 200),
          coalesce(create_booking.image, ''), create_booking.when_at, greatest(1, least(coalesce(create_booking.guests, 1), 100)),
          jsonb_build_object('slot', create_booking.slot))
  returning * into b;
  return private.plan_json(b);
end $$;

create or replace function public.cancel_booking(id uuid)
returns void language sql security definer set search_path = public as $$
  update public.plans set status = 'cancelled' where plans.id = cancel_booking.id and user_id = auth.uid()
$$;

-- Host a night at a club: a request the Circle team picks up (they confirm with the venue and artist)
create or replace function public.host_club_enquiry(venue_id text, tier int, date timestamptz, guests int, notes text, venue_name text default null, image text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b public.plans;
  label text := coalesce(nullif(trim(host_club_enquiry.venue_name), ''), 'Your club night');
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into public.plans (user_id, kind, ref_id, title, subtitle, image, starts_at, guests, status, details)
  values (me, 'host_club', host_club_enquiry.venue_id, 'Club night at ' || label,
          'Artist tier ' || host_club_enquiry.tier || ' · ' || host_club_enquiry.guests || ' guests', coalesce(host_club_enquiry.image, ''),
          host_club_enquiry.date, greatest(1, least(host_club_enquiry.guests, 100)), 'requested',
          jsonb_build_object('tier', host_club_enquiry.tier, 'notes', left(coalesce(host_club_enquiry.notes, ''), 1000)))
  returning * into b;
  return private.plan_json(b);
end $$;

-- Artist tiers for hosting: a guide, not a price list. Quotes come from the artists themselves.
create or replace function public.artist_tiers()
returns jsonb language sql immutable as $$
  select '[
    {"tier": 1, "name": "Rising DJ", "examples": "", "fee_from": 0, "note": "Local favourites, 2–3 hour sets"},
    {"tier": 2, "name": "Club headliner", "examples": "", "fee_from": 0, "note": "Regulars at the city''s best rooms"},
    {"tier": 3, "name": "National act", "examples": "", "fee_from": 0, "note": "Tour-level production"},
    {"tier": 4, "name": "Arena act", "examples": "", "fee_from": 0, "note": "Subject to availability"},
    {"tier": 5, "name": "International headliner", "examples": "", "fee_from": 0, "note": "On request through our artist desk"}
  ]'::jsonb
$$;

-- ═════════════════════════════════════════════════════════════
-- House parties on Explore, and the invites you host
-- ═════════════════════════════════════════════════════════════
alter table public.party_rsvps drop constraint if exists party_rsvps_status_check;
alter table public.party_rsvps add constraint party_rsvps_status_check
  check (status in ('requested', 'going', 'maybe', 'not_going', 'invited'));
alter table public.party_rsvps add column if not exists note text;

-- Upcoming parties: in your city first, then anywhere
create or replace function public.explore_parties()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.party_detail(h.id) order by (h.city = me.city) desc nulls last, h.starts_at), '[]'::jsonb)
  from public.house_parties h
  cross join (select city from public.profiles where id = auth.uid()) me
  where coalesce(h.ends_at, h.starts_at + interval '8 hours') > now()
    and not private.is_blocked(auth.uid(), h.host_id)
$$;

create or replace function private.guest_status(s text)
returns text language sql immutable as $$
  select case s when 'not_going' then 'declined' else s end
$$;

create or replace function public.my_invites()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'hosting', coalesce((
      select jsonb_agg(jsonb_build_object(
        'party', public.party_detail(h.id),
        'kind', 'house',
        'counts', jsonb_build_object(
          'requested', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'requested'),
          'going', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'going'),
          'maybe', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'maybe'),
          'invited', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'invited'),
          'declined', (select count(*) from public.party_rsvps r where r.party_id = h.id and r.status = 'not_going')
        ),
        'guests', coalesce((
          select jsonb_agg(private.person_card(auth.uid(), r.user_id)
                           || jsonb_build_object('status', private.guest_status(r.status), 'at', r.updated_at, 'note', r.note)
                           order by (r.status = 'requested') desc, r.updated_at desc)
          from public.party_rsvps r where r.party_id = h.id
        ), '[]'::jsonb)
      ) order by h.starts_at)
      from public.house_parties h
      where h.host_id = auth.uid() and coalesce(h.ends_at, h.starts_at + interval '8 hours') > now() - interval '1 day'
    ), '[]'::jsonb),
    'invited', coalesce((
      select jsonb_agg(public.party_detail(h.id) order by h.starts_at)
      from public.party_rsvps r join public.house_parties h on h.id = r.party_id
      where r.user_id = auth.uid() and r.status = 'invited' and coalesce(h.ends_at, h.starts_at + interval '8 hours') > now()
    ), '[]'::jsonb)
  )
$$;

create or replace function public.respond_guest(party_id uuid, user_id uuid, approve boolean)
returns text language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  h public.house_parties;
  nxt text := case when approve then 'going' else 'not_going' end;
begin
  select * into h from public.house_parties x where x.id = party_id and x.host_id = auth.uid();
  if h.id is null then raise exception 'not_host'; end if;
  update public.party_rsvps r set status = nxt, updated_at = now()
  where r.party_id = h.id and r.user_id = user_id and r.status in ('requested', 'maybe', 'going');
  if approve then
    perform private.notify(user_id, 'You''re in', 'You''re on the list for ' || h.title || '. The address is unlocked.', '/explore/party/' || h.id, h.photos[1], 'party');
  end if;
  return private.guest_status(nxt);
end $$;

create or replace function public.invite_people(party_id uuid, user_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  h public.house_parties;
  n int := 0;
  u uuid;
begin
  select * into h from public.house_parties x where x.id = party_id and x.host_id = me;
  if h.id is null then raise exception 'not_host'; end if;
  foreach u in array coalesce(user_ids, '{}') loop
    -- Only people in your Circle, and never over an answer they already gave
    continue when u = me or not private.is_connected(me, u) or private.is_blocked(me, u);
    insert into public.party_rsvps (party_id, user_id, status) values (h.id, u, 'invited')
    on conflict on constraint party_rsvps_pkey do nothing;
    if found then
      n := n + 1;
      perform private.notify(u, (select first_name from public.profiles where id = me) || ' invited you',
        h.title || ', ' || to_char(h.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM'),
        '/explore/party/' || h.id, h.photos[1], 'party');
    end if;
  end loop;
  return n;
end $$;

-- Someone asks to come → the host hears about it
create or replace function private.notify_party_rsvp()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  h public.house_parties;
begin
  if new.status = 'requested' and (TG_OP = 'INSERT' or old.status is distinct from 'requested') then
    select * into h from public.house_parties where id = new.party_id;
    perform private.notify(h.host_id, 'Someone wants in', 'New request for ' || h.title || '.', '/chats', h.photos[1], 'party');
  end if;
  return new;
end $$;
drop trigger if exists party_rsvps_notify on public.party_rsvps;
create trigger party_rsvps_notify after insert or update of status on public.party_rsvps
  for each row execute function private.notify_party_rsvp();

-- ═════════════════════════════════════════════════════════════
-- Icebreakers: built from what the two of you actually share
-- ═════════════════════════════════════════════════════════════
create or replace function private.answer_list(uid uuid, question text)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array(select jsonb_array_elements_text(a.answer)), '{}')
  from public.user_answers a join public.onboarding_questions q on q.id = a.question_id
  where a.user_id = uid and q.key = question and jsonb_typeof(a.answer) = 'array'
$$;

create or replace function public.icebreakers(other uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  them public.profiles;
  shared_badges text[];
  shared_scenes text[];
  shared_music text[];
  place text;
  common text[] := '{}';
  openers text[] := '{}';
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into them from public.profiles where id = other;
  if them.id is null or private.is_blocked(me, other) then raise exception 'not_found'; end if;

  select array_agg(distinct b.name) into shared_badges
  from public.user_badges a join public.user_badges c on c.badge_id = a.badge_id
  join public.badges b on b.id = a.badge_id
  where a.user_id = me and c.user_id = other and a.status = 'verified' and c.status = 'verified';
  shared_scenes := array(select unnest(private.answer_list(me, 'scenes')) intersect select unnest(private.answer_list(other, 'scenes')));
  shared_music := array(select unnest(private.answer_list(me, 'music')) intersect select unnest(private.answer_list(other, 'music')));
  select v.name into place from private.visible_presence(me) pr join public.venues v on v.id = pr.venue_id where pr.user_id = other limit 1;

  common := array(select 'you both have ' || x from unnest(coalesce(shared_badges, '{}')) x)
         || array(select 'you''re both into ' || replace(x, '_', ' ') from unnest(shared_scenes) x limit 2)
         || array(select 'you both listen to ' || replace(x, '_', ' ') from unnest(shared_music) x limit 2)
         || case when place is not null then array['they''re at ' || place || ' right now'] else '{}' end;

  openers := array_remove(array[
    case when shared_badges[1] is not null then 'wait, you were at ' || shared_badges[1] || ' too? best moment?' end,
    case when place is not null then 'how''s ' || place || ' tonight, worth pulling up?' end,
    case when shared_music[1] is not null then 'ok fellow ' || replace(shared_music[1], '_', ' ') || ' person: song you''ve had on repeat?' end,
    case when shared_scenes[1] is not null then 'best ' || replace(shared_scenes[1], '_', ' ') || ' spot in the city, go' end,
    'rate your weekend so far, 1 to 10',
    'what song is stuck in your head rn'
  ], null);

  return jsonb_build_object(
    'common', to_jsonb(common),
    'openers', to_jsonb(openers[1:4]),
    'games', '[{"id":"g1","a":"rooftop","b":"basement club"},{"id":"g2","a":"brunch","b":"late-night food run"},{"id":"g3","a":"concert","b":"house party"}]'::jsonb,
    'quick', to_jsonb(array['👋', 'hey ' || them.first_name || '!', 'no idea what to say so here''s a wave'])
  );
end $$;

-- ═════════════════════════════════════════════════════════════
-- Memes
-- ═════════════════════════════════════════════════════════════
create table public.memes (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  image        text not null check (image ~ '^https://'),
  top_text     text not null default '' check (char_length(top_text) <= 120),
  bottom_text  text not null default '' check (char_length(bottom_text) <= 120),
  template_id  text,
  tag          text,
  created_at   timestamptz not null default now()
);
create index memes_created on public.memes (created_at desc);
create table public.meme_laughs (meme_id uuid references public.memes (id) on delete cascade, user_id uuid references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (meme_id, user_id));
create table public.meme_saves (meme_id uuid references public.memes (id) on delete cascade, user_id uuid references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (meme_id, user_id));
create table public.meme_comments (
  id          uuid primary key default gen_random_uuid(),
  meme_id     uuid not null references public.memes (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 300),
  created_at  timestamptz not null default now()
);
create index meme_comments_meme on public.meme_comments (meme_id, created_at);
create table public.meme_comment_likes (comment_id uuid references public.meme_comments (id) on delete cascade, user_id uuid references public.profiles (id) on delete cascade, primary key (comment_id, user_id));
alter table public.memes enable row level security;
alter table public.meme_laughs enable row level security;
alter table public.meme_saves enable row level security;
alter table public.meme_comments enable row level security;
alter table public.meme_comment_likes enable row level security;

create or replace function private.meme_json(m public.memes, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id, 'image', m.image, 'top', m.top_text, 'bottom', m.bottom_text, 'template_id', m.template_id, 'tag', m.tag,
    'author', private.author_json(viewer, m.author_id),
    'laughs', (select count(*) from public.meme_laughs l where l.meme_id = m.id),
    'laughed', exists (select 1 from public.meme_laughs l where l.meme_id = m.id and l.user_id = viewer),
    'shares', 0,
    'comment_count', (select count(*) from public.meme_comments c where c.meme_id = m.id),
    'saved', exists (select 1 from public.meme_saves s where s.meme_id = m.id and s.user_id = viewer),
    'created_at', m.created_at
  )
$$;

create or replace function public.memes_feed(tag text default 'all')
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.meme_json(m, auth.uid()) order by m.created_at desc), '[]'::jsonb)
  from (
    select * from public.memes m
    where not private.is_blocked(auth.uid(), m.author_id)
      and (memes_feed.tag is null or memes_feed.tag = 'all'
           or (memes_feed.tag = 'saved' and exists (select 1 from public.meme_saves s where s.meme_id = m.id and s.user_id = auth.uid()))
           or (memes_feed.tag = 'mine' and m.author_id = auth.uid())
           or m.tag = memes_feed.tag)
    order by m.created_at desc
    limit 100
  ) m
$$;

create or replace function public.meme_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  m public.memes;
begin
  select * into m from public.memes x where x.id = meme_detail.id;
  if m.id is null or private.is_blocked(auth.uid(), m.author_id) then raise exception 'not_found'; end if;
  return private.meme_json(m, auth.uid());
end $$;

create or replace function public.create_meme(image text, top text, bottom text, template_id text default null, tag text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m public.memes;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if (select count(*) from public.memes x where x.author_id = me and x.created_at > now() - interval '1 hour') >= 20 then raise exception 'rate_limited'; end if;
  insert into public.memes (author_id, image, top_text, bottom_text, template_id, tag)
  values (me, create_meme.image, left(coalesce(create_meme.top, ''), 120), left(coalesce(create_meme.bottom, ''), 120), create_meme.template_id, create_meme.tag)
  returning * into m;
  return private.meme_json(m, me);
end $$;

create or replace function public.laugh_meme(id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  delete from public.meme_laughs l where l.meme_id = laugh_meme.id and l.user_id = me;
  if found then return false; end if;
  insert into public.meme_laughs (meme_id, user_id) values (laugh_meme.id, me);
  return true;
end $$;

create or replace function public.save_meme(id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  delete from public.meme_saves s where s.meme_id = save_meme.id and s.user_id = me;
  if found then return false; end if;
  insert into public.meme_saves (meme_id, user_id) values (save_meme.id, me);
  return true;
end $$;

create or replace function private.meme_comment_json(c public.meme_comments, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'author', private.author_json(viewer, c.user_id), 'body', c.body,
    'likes', (select count(*) from public.meme_comment_likes l where l.comment_id = c.id),
    'liked', exists (select 1 from public.meme_comment_likes l where l.comment_id = c.id and l.user_id = viewer),
    'created_at', c.created_at
  )
$$;

create or replace function public.meme_comments(id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.meme_comment_json(c, auth.uid()) order by c.created_at), '[]'::jsonb)
  from public.meme_comments c
  where c.meme_id = meme_comments.id and not private.is_blocked(auth.uid(), c.user_id)
$$;

create or replace function public.add_meme_comment(id uuid, body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c public.meme_comments;
  author uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select m.author_id into author from public.memes m where m.id = add_meme_comment.id;
  if author is null or private.is_blocked(me, author) then raise exception 'not_found'; end if;
  insert into public.meme_comments (meme_id, user_id, body) values (add_meme_comment.id, me, trim(add_meme_comment.body)) returning * into c;
  if author <> me then
    perform private.notify(author, 'New comment on your meme', left(c.body, 80), '/memes/' || add_meme_comment.id, null, 'meme');
  end if;
  return private.meme_comment_json(c, me);
end $$;

create or replace function public.like_meme_comment(id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  delete from public.meme_comment_likes l where l.comment_id = like_meme_comment.id and l.user_id = me;
  if found then return false; end if;
  insert into public.meme_comment_likes (comment_id, user_id) values (like_meme_comment.id, me);
  return true;
end $$;

-- Uploaded meme images are public (memes are shared); people only write into their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meme-media', 'meme-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "meme-media: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'meme-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ═════════════════════════════════════════════════════════════
-- Campus: colleges from the public Hipo university list (scripts/load-campuses.js),
-- joined with a college email on that college's domain
-- ═════════════════════════════════════════════════════════════
create table public.campuses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  short       text not null,
  area        text not null default '',
  domain      text not null unique,
  image       text not null default '',
  created_at  timestamptz not null default now()
);
create table public.campus_members (
  user_id      uuid primary key references public.profiles (id) on delete cascade,
  campus_id    uuid not null references public.campuses (id) on delete cascade,
  email        text not null,
  verified_at  timestamptz not null default now()
);
create table public.campus_groups (
  id          uuid primary key default gen_random_uuid(),
  campus_id   uuid not null references public.campuses (id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 60),
  kind        text not null check (kind in ('official', 'interest', 'fest_squad', 'class')),
  about       text not null default '' check (char_length(about) <= 300),
  image       text,
  created_by  uuid references public.profiles (id) on delete set null,
  fest_id     uuid,
  created_at  timestamptz not null default now()
);
create table public.campus_group_members (
  group_id   uuid references public.campus_groups (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table public.campus_group_messages (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.campus_groups (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index campus_group_messages_group on public.campus_group_messages (group_id, created_at);
-- Fests are added by the Circle team or college organisers
create table public.fests (
  id          uuid primary key default gen_random_uuid(),
  campus_id   uuid not null references public.campuses (id) on delete cascade,
  name        text not null,
  tagline     text not null default '',
  image       text not null default '',
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  lineup      jsonb not null default '[]'::jsonb,
  passes      jsonb not null default '[]'::jsonb,
  pro_night   text
);
create table public.fest_passes (
  fest_id   uuid references public.fests (id) on delete cascade,
  user_id   uuid references public.profiles (id) on delete cascade,
  pass_id   text not null,
  at        timestamptz not null default now(),
  primary key (fest_id, user_id)
);
alter table public.campuses enable row level security;
alter table public.campus_members enable row level security;
alter table public.campus_groups enable row level security;
alter table public.campus_group_members enable row level security;
alter table public.campus_group_messages enable row level security;
alter table public.fests enable row level security;
alter table public.fest_passes enable row level security;

create or replace function private.my_campus(uid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select campus_id from public.campus_members where user_id = uid
$$;

create or replace function private.campus_json(c public.campuses)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'short', c.short, 'area', c.area, 'domain', c.domain, 'image', c.image,
    'on_circle', (select count(*) from public.campus_members m where m.campus_id = c.id))
$$;

create or replace function private.group_json(g public.campus_groups, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', g.id, 'campus_id', g.campus_id, 'name', g.name, 'kind', g.kind, 'about', g.about, 'image', g.image,
    'members', (select count(*) from public.campus_group_members m where m.group_id = g.id),
    'joined', exists (select 1 from public.campus_group_members m where m.group_id = g.id and m.user_id = viewer),
    'last_message', (select x.body from public.campus_group_messages x where x.group_id = g.id order by x.created_at desc limit 1),
    'last_at', (select x.created_at from public.campus_group_messages x where x.group_id = g.id order by x.created_at desc limit 1)
  )
$$;

create or replace function private.fest_json(f public.fests, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', f.id, 'campus_id', f.campus_id, 'campus', (select short from public.campuses where id = f.campus_id),
    'name', f.name, 'tagline', f.tagline, 'image', f.image, 'starts_at', f.starts_at, 'ends_at', f.ends_at,
    'lineup', f.lineup, 'passes', f.passes, 'pro_night', f.pro_night,
    'going', (select count(*) from public.fest_passes p where p.fest_id = f.id),
    'squads', (select count(*) from public.campus_groups g where g.fest_id = f.id),
    'i_am_going', exists (select 1 from public.fest_passes p where p.fest_id = f.id and p.user_id = viewer),
    'my_pass', (select p.pass_id from public.fest_passes p where p.fest_id = f.id and p.user_id = viewer),
    'faces', coalesce((select jsonb_agg(private.person_card(viewer, p.user_id))
                       from (select user_id from public.fest_passes x where x.fest_id = f.id and x.user_id <> viewer
                             and not private.is_blocked(viewer, x.user_id) order by x.at desc limit 8) p), '[]'::jsonb)
  )
$$;

create or replace function public.campus_home()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mine uuid := private.my_campus(me);
begin
  if me is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'me', jsonb_build_object(
      'campus', (select private.campus_json(c) from public.campuses c where c.id = mine),
      'verified', mine is not null,
      'email', (select email from public.campus_members where user_id = me)
    ),
    -- Colleges with people already on Circle (you can also just enter your college email)
    'campuses', coalesce((
      select jsonb_agg(private.campus_json(c) order by (select count(*) from public.campus_members m where m.campus_id = c.id) desc)
      from public.campuses c where exists (select 1 from public.campus_members m where m.campus_id = c.id)
    ), '[]'::jsonb),
    'groups', case when mine is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.group_json(g, me) order by g.kind = 'official' desc, g.created_at)
      from public.campus_groups g where g.campus_id = mine
    ), '[]'::jsonb) end,
    'fests', coalesce((
      select jsonb_agg(private.fest_json(f, me) order by (f.campus_id = mine) desc, f.starts_at)
      from public.fests f where f.ends_at > now()
    ), '[]'::jsonb),
    'people', case when mine is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.person_card(me, m.user_id))
      from (select user_id from public.campus_members x where x.campus_id = mine and x.user_id <> me
            and not private.is_blocked(me, x.user_id) order by x.verified_at desc limit 30) m
    ), '[]'::jsonb) end
  );
end $$;

-- The email's domain must belong to a college on the list (or a subdomain of it, like student.iitb.ac.in)
create or replace function public.verify_campus(campus_id uuid, email text)
returns boolean language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  addr text := lower(trim(email));
  dom text := split_part(addr, '@', 2);
  c public.campuses;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  select * into c from public.campuses x
  where (campus_id is null or x.id = campus_id) and (dom = x.domain or dom like '%.' || x.domain)
  order by length(x.domain) desc limit 1;
  if c.id is null then raise exception 'not_a_college_email'; end if;
  insert into public.campus_members (user_id, campus_id, email) values (me, c.id, addr)
  on conflict (user_id) do update set campus_id = excluded.campus_id, email = excluded.email, verified_at = now();
  return true;
end $$;

create or replace function public.join_group(id uuid, "join" boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  g public.campus_groups;
begin
  select * into g from public.campus_groups x where x.id = join_group.id;
  if g.id is null or g.campus_id is distinct from private.my_campus(me) then raise exception 'not_found'; end if;
  if join_group."join" then
    insert into public.campus_group_members (group_id, user_id) values (g.id, me) on conflict do nothing;
  else
    delete from public.campus_group_members m where m.group_id = g.id and m.user_id = me;
  end if;
  return join_group."join";
end $$;

create or replace function public.create_group(name text, kind text, about text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mine uuid := private.my_campus(me);
  g public.campus_groups;
begin
  if mine is null then raise exception 'not_verified'; end if;
  if create_group.kind = 'official' then raise exception 'not_allowed'; end if;
  insert into public.campus_groups (campus_id, name, kind, about, created_by)
  values (mine, trim(create_group.name), create_group.kind, trim(coalesce(create_group.about, '')), me) returning * into g;
  insert into public.campus_group_members (group_id, user_id) values (g.id, me);
  return private.group_json(g, me);
end $$;

create or replace function public.group_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  g public.campus_groups;
begin
  select * into g from public.campus_groups x where x.id = group_detail.id;
  if g.id is null or g.campus_id is distinct from private.my_campus(me) then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'group', private.group_json(g, me),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'group_id', m.group_id, 'body', m.body, 'created_at', m.created_at,
        'sender', private.author_json(me, m.sender_id) || jsonb_build_object('initial', upper(left(p.first_name, 1)))
      ) order by m.created_at)
      from (select * from public.campus_group_messages x where x.group_id = g.id order by x.created_at desc limit 200) m
      join public.profiles p on p.id = m.sender_id
      where not private.is_blocked(me, m.sender_id)
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.send_group_message(id uuid, body text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.campus_group_members m where m.group_id = send_group_message.id and m.user_id = me) then
    raise exception 'not_a_member';
  end if;
  insert into public.campus_group_messages (group_id, sender_id, body) values (send_group_message.id, me, trim(send_group_message.body));
end $$;

create or replace function public.fest_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  f public.fests;
begin
  select * into f from public.fests x where x.id = fest_detail.id;
  if f.id is null then raise exception 'not_found'; end if;
  return private.fest_json(f, auth.uid());
end $$;

create or replace function public.get_fest_pass(id uuid, pass_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  f public.fests;
begin
  select * into f from public.fests x where x.id = get_fest_pass.id;
  if f.id is null then raise exception 'not_found'; end if;
  if not exists (select 1 from jsonb_array_elements(f.passes) p where p->>'id' = get_fest_pass.pass_id) then raise exception 'invalid_pass'; end if;
  insert into public.fest_passes (fest_id, user_id, pass_id) values (f.id, auth.uid(), get_fest_pass.pass_id)
  on conflict (fest_id, user_id) do update set pass_id = excluded.pass_id, at = now();
  return true;
end $$;

-- A squad for a fest: a group at the fest's college, with you in it
create or replace function public.create_fest_squad(id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  f public.fests;
  gid uuid;
begin
  select * into f from public.fests x where x.id = create_fest_squad.id;
  if f.id is null then raise exception 'not_found'; end if;
  if private.my_campus(me) is distinct from f.campus_id then raise exception 'not_your_campus'; end if;
  insert into public.campus_groups (campus_id, name, kind, about, created_by, fest_id)
  values (f.campus_id, (select first_name from public.profiles where id = me) || '''s ' || f.name || ' squad', 'fest_squad', 'Going to ' || f.name || ' together', me, f.id)
  returning campus_groups.id into gid;
  insert into public.campus_group_members (group_id, user_id) values (gid, me);
  return gid;
end $$;

-- ═════════════════════════════════════════════════════════════
-- Circle Presents: nights the Circle team hosts. Apply → confirmed (or waitlist) by the team →
-- after the night, pick who you clicked with; mutual picks connect.
-- ═════════════════════════════════════════════════════════════
create table public.circle_events (
  id            uuid primary key default gen_random_uuid(),
  series        text not null default 'Circle Presents',
  title         text not null,
  tagline       text not null default '',
  image         text not null default '',
  starts_at     timestamptz not null,
  area          text not null default '',
  venue         text,
  price         int not null default 0,
  capacity      int not null check (capacity > 0),
  how           text[] not null default '{}',
  dress         text,
  badge         text not null default '',
  sparks_open   boolean not null default false,
  created_at    timestamptz not null default now()
);
create table public.circle_event_guests (
  event_id    uuid references public.circle_events (id) on delete cascade,
  user_id     uuid references public.profiles (id) on delete cascade,
  status      text not null default 'applied' check (status in ('applied', 'confirmed', 'waitlist', 'attended')),
  pass_code   text not null default private.short_code(),
  applied_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
create table public.circle_event_sparks (
  event_id   uuid references public.circle_events (id) on delete cascade,
  from_user  uuid references public.profiles (id) on delete cascade,
  to_user    uuid references public.profiles (id) on delete cascade,
  primary key (event_id, from_user, to_user)
);
alter table public.circle_events enable row level security;
alter table public.circle_event_guests enable row level security;
alter table public.circle_event_sparks enable row level security;

create or replace function private.circle_event_json(e public.circle_events, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with mine as (select * from public.circle_event_guests g where g.event_id = e.id and g.user_id = viewer),
  applied as (select g.user_id, p.gender from public.circle_event_guests g join public.profiles p on p.id = g.user_id where g.event_id = e.id)
  select jsonb_build_object(
    'id', e.id, 'series', e.series, 'title', e.title, 'tagline', e.tagline, 'image', e.image, 'starts_at', e.starts_at,
    'area', e.area,
    'venue', case when (select status from mine) in ('confirmed', 'attended') then e.venue end,
    'price', e.price, 'capacity', e.capacity,
    'applied', (select count(*) from applied),
    'ratio', jsonb_build_object(
      'women', coalesce(round(100.0 * (select count(*) from applied where gender = 'woman') / nullif((select count(*) from applied), 0)), 50),
      'men', coalesce(round(100.0 * (select count(*) from applied where gender = 'man') / nullif((select count(*) from applied), 0)), 50)),
    'how', to_jsonb(e.how), 'dress', e.dress, 'badge', e.badge,
    'status', coalesce((select status from mine), 'open'),
    'pass_code', case when (select status from mine) in ('confirmed', 'attended') then (select pass_code from mine) end,
    'sparks_open', e.sparks_open and (select status from mine) = 'attended',
    'attendees', case when e.sparks_open and (select status from mine) = 'attended' then coalesce((
      select jsonb_agg(private.person_card(viewer, g.user_id))
      from public.circle_event_guests g where g.event_id = e.id and g.status = 'attended' and g.user_id <> viewer
        and not private.is_blocked(viewer, g.user_id)
    ), '[]'::jsonb) else '[]'::jsonb end,
    'my_sparks', coalesce((select jsonb_agg(s.to_user) from public.circle_event_sparks s where s.event_id = e.id and s.from_user = viewer), '[]'::jsonb)
  )
$$;

create or replace function public.circle_events()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.circle_event_json(e, auth.uid()) order by e.starts_at), '[]'::jsonb)
  from public.circle_events e
  where e.starts_at > now() - interval '2 days'
$$;

create or replace function public.circle_event(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  e public.circle_events;
begin
  select * into e from public.circle_events x where x.id = circle_event.id;
  if e.id is null then raise exception 'not_found'; end if;
  return private.circle_event_json(e, auth.uid());
end $$;

create or replace function public.apply_circle_event(id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.circle_events e where e.id = apply_circle_event.id and e.starts_at > now()) then raise exception 'not_found'; end if;
  insert into public.circle_event_guests (event_id, user_id) values (apply_circle_event.id, me) on conflict do nothing;
  return (select status from public.circle_event_guests g where g.event_id = apply_circle_event.id and g.user_id = me);
end $$;

-- Picks are private; a pick that's returned makes a connection (and a chat)
create or replace function public.send_sparks(id uuid, user_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  u uuid;
  conn uuid;
  matched jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from public.circle_event_guests g join public.circle_events e on e.id = g.event_id
                 where g.event_id = id and g.user_id = me and g.status = 'attended' and e.sparks_open) then
    raise exception 'sparks_closed';
  end if;
  foreach u in array coalesce(user_ids, '{}') loop
    continue when u = me or not exists (select 1 from public.circle_event_guests g where g.event_id = id and g.user_id = u and g.status = 'attended');
    insert into public.circle_event_sparks (event_id, from_user, to_user) values (id, me, u) on conflict do nothing;
    if exists (select 1 from public.circle_event_sparks s where s.event_id = id and s.from_user = u and s.to_user = me) then
      insert into public.connections (user_a, user_b) values (least(me, u), greatest(me, u))
      on conflict (user_a, user_b) do update set user_a = excluded.user_a returning connections.id into conn;
      insert into public.conversations (connection_id) values (conn) on conflict (connection_id) do nothing;
      matched := matched || jsonb_build_object('user_id', u, 'first_name', (select first_name from public.profiles where profiles.id = u));
      perform private.notify(u, 'It''s mutual', (select first_name from public.profiles where profiles.id = me) || ' picked you too. You''re connected.', '/user/' || me, null, 'spark');
    end if;
  end loop;
  return matched;
end $$;

-- ═════════════════════════════════════════════════════════════
-- Live streams: listed while live. Ingest (Mux / Cloudflare Stream) writes these rows.
-- ═════════════════════════════════════════════════════════════
create table public.live_streams (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null,
  category    text not null default 'Nightlife',
  video       text not null,
  thumbnail   text not null default '',
  viewers     int not null default 0,
  tagged      jsonb,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz
);
alter table public.live_streams enable row level security;

create or replace function private.live_json(s public.live_streams, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'title', s.title, 'thumbnail', s.thumbnail, 'video', s.video, 'viewers', s.viewers,
    'category', s.category, 'started_at', s.started_at, 'tagged', s.tagged,
    'creator', jsonb_build_object('id', p.id, 'name', p.first_name, 'username', p.username,
                                  'photo', private.first_photo(p.id), 'verified', false, 'connected', private.is_connected(viewer, p.id),
                                  'followers', 0)
  )
  from public.profiles p where p.id = s.host_id
$$;

create or replace function public.live_streams()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.live_json(s, auth.uid()) order by s.viewers desc), '[]'::jsonb)
  from public.live_streams s where s.ended_at is null and not private.is_blocked(auth.uid(), s.host_id)
$$;

create or replace function public.live_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.live_streams;
begin
  select * into s from public.live_streams x where x.id = live_detail.id and x.ended_at is null;
  if s.id is null then raise exception 'not_found'; end if;
  return private.live_json(s, auth.uid());
end $$;

-- ═════════════════════════════════════════════════════════════
-- Games: real people, matched in a lobby, moves sent over Realtime (game:{match id})
-- ═════════════════════════════════════════════════════════════
create table public.game_lobby (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  game       text not null check (game in ('tictactoe', 'connect4')),
  seen_at    timestamptz not null default now()
);
create table public.game_matches (
  id          uuid primary key default gen_random_uuid(),
  game        text not null check (game in ('tictactoe', 'connect4')),
  player_a    uuid not null references public.profiles (id) on delete cascade, -- asked (moves first in round 1)
  player_b    uuid not null references public.profiles (id) on delete cascade, -- was asked
  status      text not null default 'invited' check (status in ('invited', 'active', 'declined', 'cancelled', 'done')),
  winner      uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index game_matches_b on public.game_matches (player_b, status);
alter table public.game_lobby enable row level security;
alter table public.game_matches enable row level security;

create or replace function private.opponent_json(viewer uuid, uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  -- Matchmaking shows the opponent's photo (product decision, see types/explore.ts Opponent)
  select jsonb_build_object(
    'id', p.id, 'name', p.first_name, 'username', coalesce(p.username, ''), 'photo', coalesce(private.first_photo(p.id), ''),
    'age', private.age_of(p.dob), 'city', coalesce(p.city, ''), 'badges', private.badges_json(p.id, 3),
    'games_won', (select count(*) from public.game_matches m where m.winner = p.id)
  )
  from public.profiles p where p.id = uid
$$;

create or replace function public.games()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'games', jsonb_build_array(
      jsonb_build_object('id', 'tictactoe', 'name', 'Noughts & Crosses', 'tagline', 'Three in a row. Fast, a little cutthroat.',
        'players', '1 vs 1', 'minutes', '2 min', 'playable', true,
        'online', (select count(*) from public.game_lobby l where l.game = 'tictactoe' and l.seen_at > now() - interval '20 seconds')
                + 2 * (select count(*) from public.game_matches m where m.game = 'tictactoe' and m.status = 'active' and m.updated_at > now() - interval '10 minutes')),
      jsonb_build_object('id', 'connect4', 'name', 'Four in a Row', 'tagline', 'Drop discs, block, connect four.',
        'players', '1 vs 1', 'minutes', '5 min', 'playable', true,
        'online', (select count(*) from public.game_lobby l where l.game = 'connect4' and l.seen_at > now() - interval '20 seconds')
                + 2 * (select count(*) from public.game_matches m where m.game = 'connect4' and m.status = 'active' and m.updated_at > now() - interval '10 minutes'))
    ),
    'coming_soon', '["Ludo", "Uno", "Word Duel", "8-Ball Pool"]'::jsonb
  )
$$;

-- Call every few seconds while on the match screen: keeps you in the lobby, and answers with
-- someone who asked you to play (incoming), or someone else waiting for the same game (candidate).
create or replace function public.game_lobby(game text, exclude uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  m public.game_matches;
  cand uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into public.game_lobby (user_id, game, seen_at) values (me, game, now())
  on conflict (user_id) do update set game = excluded.game, seen_at = now();

  select * into m from public.game_matches x
  where x.player_b = me and x.status = 'invited' and x.game = game and x.created_at > now() - interval '1 minute'
  order by x.created_at desc limit 1;

  select l.user_id into cand from public.game_lobby l
  where l.game = game and l.user_id <> me and l.seen_at > now() - interval '15 seconds'
    and (exclude is null or l.user_id <> exclude)
    and not private.is_blocked(me, l.user_id)
    and not exists (select 1 from public.game_matches x where x.status = 'invited' and x.created_at > now() - interval '1 minute'
                    and (x.player_a = l.user_id or x.player_b = l.user_id))
  order by l.seen_at desc limit 1;

  return jsonb_build_object(
    'incoming', case when m.id is null then null else jsonb_build_object('match_id', m.id, 'opponent', private.opponent_json(me, m.player_a)) end,
    'candidate', case when cand is null then null else private.opponent_json(me, cand) end
  );
end $$;

create or replace function public.leave_game_lobby()
returns void language sql security definer set search_path = public as $$
  delete from public.game_lobby where user_id = auth.uid();
  update public.game_matches set status = 'cancelled', updated_at = now()
  where player_a = auth.uid() and status = 'invited';
$$;

create or replace function public.challenge_player(game text, opponent uuid)
returns uuid language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  mid uuid;
begin
  if me is null or opponent = me or private.is_blocked(me, opponent) then raise exception 'not_allowed'; end if;
  update public.game_matches set status = 'cancelled', updated_at = now() where player_a = me and status = 'invited';
  insert into public.game_matches (game, player_a, player_b) values (game, me, opponent) returning id into mid;
  return mid;
end $$;

create or replace function public.answer_challenge(match_id uuid, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  m public.game_matches;
begin
  update public.game_matches x set status = case when accept then 'active' else 'declined' end, updated_at = now()
  where x.id = match_id and x.player_b = auth.uid() and x.status = 'invited'
  returning * into m;
  if m.id is null then raise exception 'not_found'; end if;
  if accept then delete from public.game_lobby where user_id in (m.player_a, m.player_b); end if;
  return m.status;
end $$;

create or replace function public.match_state(match_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  m public.game_matches;
begin
  select * into m from public.game_matches x where x.id = match_id and me in (x.player_a, x.player_b);
  if m.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'id', m.id, 'game', m.game, 'status', m.status,
    'role', case when m.player_a = me then 'a' else 'b' end,
    'opponent', private.opponent_json(me, case when m.player_a = me then m.player_b else m.player_a end)
  );
end $$;

-- Each player reports the round they saw end; a win is only counted when both report the same winner
create or replace function public.report_game_result(match_id uuid, winner uuid)
returns void language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
begin
  update public.game_matches x set winner = coalesce(winner, x.winner), updated_at = now()
  where x.id = match_id and auth.uid() in (x.player_a, x.player_b) and x.status = 'active'
    and (winner is null or winner in (x.player_a, x.player_b));
end $$;

-- Someone asked you to play → banner/push
create or replace function private.notify_challenge()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.notify(new.player_b, (select first_name from public.profiles where id = new.player_a) || ' wants to play',
    case new.game when 'connect4' then 'Four in a Row' else 'Noughts & Crosses' end || '. Open Games to accept.',
    '/games/match?game=' || new.game, null, 'game');
  return new;
end $$;
drop trigger if exists game_matches_notify on public.game_matches;
create trigger game_matches_notify after insert on public.game_matches
  for each row execute function private.notify_challenge();

-- ═════════════════════════════════════════════════════════════
-- Permissions: helpers stay private; the API is for signed-in people
-- ═════════════════════════════════════════════════════════════
revoke all on function
  private.person_card(uuid, uuid), private.display_name(uuid, uuid), private.author_json(uuid, uuid), private.short_code(),
  private.notify(uuid, text, text, text, text, text, boolean), private.notify_on_request(), private.plan_json(public.plans),
  private.guest_status(text), private.notify_party_rsvp(), private.answer_list(uuid, text),
  private.meme_json(public.memes, uuid), private.meme_comment_json(public.meme_comments, uuid),
  private.my_campus(uuid), private.campus_json(public.campuses), private.group_json(public.campus_groups, uuid),
  private.fest_json(public.fests, uuid), private.circle_event_json(public.circle_events, uuid),
  private.live_json(public.live_streams, uuid), private.opponent_json(uuid, uuid), private.notify_challenge()
from public, anon, authenticated;
-- Column defaults run as the inserting role
grant execute on function private.short_code() to authenticated;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.badge_counts()', 'public.notifications()', 'public.venue_basics(uuid)',
    'public.my_bookings()', 'public.booking_detail(uuid)',
    'public.create_booking(text, text, timestamptz, int, text, text, text, text, text)', 'public.cancel_booking(uuid)',
    'public.host_club_enquiry(text, int, timestamptz, int, text, text, text)', 'public.artist_tiers()',
    'public.explore_parties()', 'public.my_invites()', 'public.respond_guest(uuid, uuid, boolean)', 'public.invite_people(uuid, uuid[])',
    'public.icebreakers(uuid)',
    'public.memes_feed(text)', 'public.meme_detail(uuid)', 'public.create_meme(text, text, text, text, text)', 'public.laugh_meme(uuid)',
    'public.save_meme(uuid)', 'public.meme_comments(uuid)', 'public.add_meme_comment(uuid, text)', 'public.like_meme_comment(uuid)',
    'public.campus_home()', 'public.verify_campus(uuid, text)', 'public.join_group(uuid, boolean)', 'public.create_group(text, text, text)',
    'public.group_detail(uuid)', 'public.send_group_message(uuid, text)', 'public.fest_detail(uuid)', 'public.get_fest_pass(uuid, text)',
    'public.create_fest_squad(uuid)',
    'public.circle_events()', 'public.circle_event(uuid)', 'public.apply_circle_event(uuid)', 'public.send_sparks(uuid, uuid[])',
    'public.live_streams()', 'public.live_detail(uuid)',
    'public.games()', 'public.game_lobby(text, uuid)', 'public.leave_game_lobby()', 'public.challenge_player(text, uuid)',
    'public.answer_challenge(uuid, boolean)', 'public.match_state(uuid)', 'public.report_game_result(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
