-- Plus One (couple entry at clubs) and Circle Stage (bookable artists), plus a general
-- in-app notifications table that also triggers push.

-- ─────────────────────────────────────────────────────────────
-- Door prices (clubs)
-- ─────────────────────────────────────────────────────────────
alter table public.venues
  add column entry_couple int check (entry_couple >= 0),
  add column entry_stag int check (entry_stag >= 0),      -- null = stags aren't let in
  add column entry_ladies int check (entry_ladies >= 0),
  add column entry_note text;

create or replace function private.entry_json(v public.venues)
returns jsonb language sql immutable as $$
  select case when v.entry_couple is null then null else jsonb_build_object(
    'couple', v.entry_couple, 'stag', v.entry_stag, 'ladies', coalesce(v.entry_ladies, 0), 'note', v.entry_note
  ) end
$$;

-- ─────────────────────────────────────────────────────────────
-- In-app notifications (Alerts screen); each row is also pushed
-- ─────────────────────────────────────────────────────────────
create table public.app_notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null,
  body        text not null,
  image       text,
  href        text not null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index app_notifications_user on public.app_notifications (user_id, created_at desc);
alter table public.app_notifications enable row level security;
create policy "app_notifications: own" on public.app_notifications for select to authenticated using (user_id = auth.uid());

create trigger app_notifications_push after insert on public.app_notifications
  for each row execute function private.push_on_change();

create or replace function public.notifications()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'title', n.title, 'body', n.body, 'image', n.image, 'href', n.href,
    'created_at', n.created_at, 'read', n.read_at is not null
  ) order by n.created_at desc), '[]'::jsonb)
  from (select * from public.app_notifications where user_id = auth.uid() order by created_at desc limit 100) n
$$;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update public.app_notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

create or replace function private.notify(uid uuid, title text, body text, href text, image text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.app_notifications (user_id, title, body, href, image) values (uid, title, body, href, image)
$$;

-- ─────────────────────────────────────────────────────────────
-- Plus One
-- ─────────────────────────────────────────────────────────────
create table public.plus_ones (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  venue_id     uuid not null references public.venues (id) on delete cascade,
  starts_at    timestamptz not null,
  note         text not null default '' check (char_length(note) <= 140),
  looking_for  text not null check (looking_for in ('women', 'men', 'anyone')),
  status       text not null default 'open' check (status in ('open', 'matched', 'cancelled', 'expired')),
  matched_id   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index plus_ones_open on public.plus_ones (venue_id, starts_at) where status = 'open';
create unique index plus_ones_one_open on public.plus_ones (user_id) where status = 'open';

create table public.plus_one_volunteers (
  plus_one_id  uuid not null references public.plus_ones (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'in' check (status in ('in', 'picked', 'passed', 'withdrawn')),
  created_at   timestamptz not null default now(),
  primary key (plus_one_id, user_id)
);

alter table public.plus_ones enable row level security;
alter table public.plus_one_volunteers enable row level security;
-- Everything goes through the functions below.

create or replace function private.gender_fits(looking_for text, gender text)
returns boolean language sql immutable as $$
  select looking_for = 'anyone' or (looking_for = 'women' and gender = 'woman') or (looking_for = 'men' and gender = 'man')
$$;

/** Someone you aren't connected to: first letter, age, badges, vibe. Full first name once matched or connected. */
create or replace function private.plus_person(viewer uuid, uid uuid, revealed boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'name', case when revealed or private.is_connected(viewer, p.id) then p.first_name else upper(left(p.first_name, 1)) || '.' end,
    'is_initial', not (revealed or private.is_connected(viewer, p.id)),
    'age', private.age_of(p.dob),
    'badges', private.badges_json(p.id, 3),
    'vibe', private.compatibility(viewer, p.id),
    'photo', null
  )
  from public.profiles p where p.id = uid
$$;

create or replace function private.plus_one_json(r public.plus_ones, viewer uuid)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'id', r.id,
    'venue', jsonb_build_object('id', v.id, 'name', v.name, 'area', coalesce(v.city, ''), 'image', '', 'entry', private.entry_json(v)),
    'starts_at', r.starts_at,
    'note', r.note,
    'looking_for', r.looking_for,
    'host', case when r.user_id = viewer
      then jsonb_build_object('id', viewer, 'name', 'You', 'is_initial', false, 'age', null, 'badges', '[]'::jsonb, 'vibe', 100, 'photo', null)
      else private.plus_person(viewer, r.user_id, r.matched_id = viewer) end,
    'is_mine', r.user_id = viewer,
    'status', r.status,
    'my_status', coalesce((
      select case pv.status when 'in' then 'volunteered' when 'picked' then 'matched' when 'passed' then 'passed' else 'none' end
      from public.plus_one_volunteers pv where pv.plus_one_id = r.id and pv.user_id = viewer
    ), 'none'),
    'volunteer_count', (select count(*) from public.plus_one_volunteers pv where pv.plus_one_id = r.id and pv.status <> 'withdrawn'),
    'volunteers', case when r.user_id = viewer and r.status = 'open' then coalesce((
      select jsonb_agg(private.plus_person(viewer, pv.user_id, false) order by pv.created_at)
      from public.plus_one_volunteers pv
      where pv.plus_one_id = r.id and pv.status = 'in' and not private.is_blocked(viewer, pv.user_id)
    ), '[]'::jsonb) else '[]'::jsonb end,
    'matched_with', case when r.user_id = viewer and r.matched_id is not null then private.plus_person(viewer, r.matched_id, true) end,
    'pass_id', null,
    'saves', case when v.entry_stag is null then 0 else greatest(0, v.entry_stag - coalesce(v.entry_couple, 0) / 2) end,
    'created_at', r.created_at
  )
  from public.venues v where v.id = r.venue_id
$$;

create or replace function public.plusone_board()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  my_gender text;
  loc extensions.geography;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select gender into my_gender from public.profiles where id = me;
  select geog into loc from public.user_locations where user_id = me;

  return jsonb_build_object(
    'mine', coalesce((
      select jsonb_agg(private.plus_one_json(r, me) order by r.starts_at)
      from public.plus_ones r where r.user_id = me and r.status in ('open', 'matched') and r.starts_at > now() - interval '6 hours'
    ), '[]'::jsonb),
    'open', coalesce((
      select jsonb_agg(private.plus_one_json(r, me) order by r.starts_at)
      from public.plus_ones r join public.venues v on v.id = r.venue_id
      where r.user_id <> me
        and (r.status = 'open' or r.matched_id = me)
        and r.starts_at > now() - interval '2 hours'
        and private.gender_fits(r.looking_for, my_gender)
        and not private.is_blocked(me, r.user_id)
        and (loc is null or st_dwithin(v.geog, loc, 15000))
    ), '[]'::jsonb),
    'reach', 0
  );
end $$;

create or replace function public.plusone_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r public.plus_ones;
begin
  select * into r from public.plus_ones x where x.id = plusone_detail.id;
  if r.id is null or private.is_blocked(auth.uid(), r.user_id) then raise exception 'not_found'; end if;
  return private.plus_one_json(r, auth.uid());
end $$;

create or replace function public.plusone_create(venue_id uuid, starts_at timestamptz, note text, looking_for text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  v public.venues;
  r public.plus_ones;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into v from public.venues x where x.id = plusone_create.venue_id;
  if v.id is null or v.entry_couple is null then raise exception 'not_a_club'; end if;
  if plusone_create.starts_at < now() - interval '1 hour' or plusone_create.starts_at > now() + interval '7 days' then raise exception 'invalid_time'; end if;
  if exists (select 1 from public.plus_ones x where x.user_id = me and x.status = 'open') then raise exception 'one_at_a_time'; end if;

  insert into public.plus_ones (user_id, venue_id, starts_at, note, looking_for)
  values (me, v.id, plusone_create.starts_at, left(trim(coalesce(plusone_create.note, '')), 140), plusone_create.looking_for)
  returning * into r;

  -- Tell people it fits: right gender, nearby (15 km), active in the last day, not blocked, not ghosting
  perform private.notify(p.id,
    upper(left(me_p.first_name, 1)) || '. needs a +1',
    'Couple entry at ' || v.name || ', ' || to_char(r.starts_at at time zone 'Asia/Kolkata', 'Dy HH12:MI AM') || '. Say you''re in.',
    '/plusone/' || r.id)
  from public.profiles p
  join public.user_locations l on l.user_id = p.id
  cross join (select first_name from public.profiles where id = me) me_p
  where p.id <> me
    and p.onboarding_completed and not p.ghost_mode
    and private.gender_fits(r.looking_for, p.gender)
    and l.updated_at > now() - interval '24 hours'
    and st_dwithin(l.geog, v.geog, 15000)
    and not private.is_blocked(me, p.id)
    and coalesce((private.settings_of(p.id)->'notify'->>'fomo')::boolean, true)
  limit 300;

  return private.plus_one_json(r, me);
end $$;

create or replace function public.plusone_volunteer(id uuid)
returns text language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  r public.plus_ones;
  my_gender text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into r from public.plus_ones x where x.id = plusone_volunteer.id;
  select gender into my_gender from public.profiles where profiles.id = me;
  if r.id is null or r.status <> 'open' or r.user_id = me or private.is_blocked(me, r.user_id)
     or not private.gender_fits(r.looking_for, my_gender) then raise exception 'not_found'; end if;
  if (select count(*) from public.plus_one_volunteers pv where pv.user_id = me and pv.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  insert into public.plus_one_volunteers (plus_one_id, user_id) values (r.id, me)
  on conflict (plus_one_id, user_id) do update set status = 'in';
  perform private.notify(r.user_id,
    (select upper(left(first_name, 1)) || '. is in' from public.profiles where profiles.id = me),
    'Someone wants to be your +1. Pick who you go with.',
    '/plusone/' || r.id);
  return 'volunteered';
end $$;

create or replace function public.plusone_withdraw(id uuid)
returns boolean language sql security definer set search_path = public as $$
  update public.plus_one_volunteers set status = 'withdrawn'
  where plus_one_id = plusone_withdraw.id and user_id = auth.uid() and status = 'in'
  returning true
$$;

-- Picking is mutual consent: it connects you both and opens a chat.
create or replace function public.plusone_pick(id uuid, user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  r public.plus_ones;
  conn uuid;
  v public.venues;
begin
  select * into r from public.plus_ones x where x.id = plusone_pick.id and x.user_id = me for update;
  if r.id is null or r.status <> 'open' then raise exception 'not_found'; end if;
  if not exists (select 1 from public.plus_one_volunteers pv where pv.plus_one_id = r.id and pv.user_id = plusone_pick.user_id and pv.status = 'in') then
    raise exception 'not_a_volunteer';
  end if;

  update public.plus_ones set status = 'matched', matched_id = plusone_pick.user_id where plus_ones.id = r.id returning * into r;
  update public.plus_one_volunteers set status = case when plus_one_volunteers.user_id = plusone_pick.user_id then 'picked' else 'passed' end
  where plus_one_id = r.id and status = 'in';

  insert into public.connections (user_a, user_b)
  values (least(me, plusone_pick.user_id), greatest(me, plusone_pick.user_id))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a
  returning connections.id into conn;
  insert into public.conversations (connection_id) values (conn) on conflict (connection_id) do nothing;

  select * into v from public.venues where venues.id = r.venue_id;
  perform private.notify(plusone_pick.user_id,
    (select first_name || ' picked you' from public.profiles where profiles.id = me),
    'You''re their +1 at ' || v.name || '. You can chat now.',
    '/plusone/' || r.id);
  return private.plus_one_json(r, me);
end $$;

create or replace function public.plusone_cancel(id uuid)
returns boolean language sql security definer set search_path = public as $$
  update public.plus_ones set status = 'cancelled' where plus_ones.id = plusone_cancel.id and user_id = auth.uid() and status = 'open'
  returning true
$$;

select cron.schedule('circle-expire-plus-ones', '*/30 * * * *',
  $$ update public.plus_ones set status = 'expired' where status = 'open' and starts_at < now() - interval '3 hours' $$);

-- ─────────────────────────────────────────────────────────────
-- Circle Stage: artists, bookings, reviews
-- ─────────────────────────────────────────────────────────────
create table public.artists (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references public.profiles (id) on delete cascade,
  stage_name      text not null check (char_length(stage_name) between 2 and 40),
  kind            text not null check (kind in ('DJ', 'Singer', 'Band', 'Musician', 'Comedian', 'Photographer', 'Mixologist', 'Host')),
  tags            text[] not null default '{}',
  city            text not null default '',
  bio             text not null default '' check (char_length(bio) <= 400),
  photos          text[] not null check (array_length(photos, 1) between 1 and 8),
  links           jsonb not null default '[]'::jsonb,
  packages        jsonb not null check (jsonb_array_length(packages) between 1 and 4),
  travels         boolean not null default true,
  equipment       boolean not null default false,
  available_days  int[] not null default '{5,6}',
  verified        boolean not null default false,
  status          text not null default 'live' check (status in ('live', 'review', 'hidden')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index artists_kind on public.artists (kind) where status = 'live';

create table public.artist_bookings (
  id          uuid primary key default gen_random_uuid(),
  artist_id   uuid not null references public.artists (id) on delete cascade,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  package     jsonb not null,
  date        timestamptz not null,
  event_type  text not null check (event_type in ('House party', 'Club night', 'Birthday', 'Wedding', 'Corporate', 'Other')),
  place       text not null,
  guests      int not null check (guests between 1 and 5000),
  notes       text not null default '' check (char_length(notes) <= 300),
  status      text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  total       int not null,
  fee         int not null,
  created_at  timestamptz not null default now()
);
create index artist_bookings_artist on public.artist_bookings (artist_id, date);

create table public.artist_reviews (
  id          uuid primary key default gen_random_uuid(),
  artist_id   uuid not null references public.artists (id) on delete cascade,
  booking_id  uuid not null unique references public.artist_bookings (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  rating      int not null check (rating between 1 and 5),
  body        text not null default '' check (char_length(body) <= 400),
  created_at  timestamptz not null default now()
);

alter table public.artists enable row level security;
alter table public.artist_bookings enable row level security;
alter table public.artist_reviews enable row level security;

create or replace function private.artist_json(a public.artists, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', a.id, 'user_id', a.user_id, 'stage_name', a.stage_name, 'kind', a.kind, 'tags', to_jsonb(a.tags),
    'city', a.city, 'bio', a.bio, 'photos', to_jsonb(a.photos), 'links', a.links, 'packages', a.packages,
    'price_from', (select min((p->>'price')::int) from jsonb_array_elements(a.packages) p),
    'rating', coalesce((select round(avg(r.rating)::numeric, 1) from public.artist_reviews r where r.artist_id = a.id), 0),
    'reviews_count', (select count(*) from public.artist_reviews r where r.artist_id = a.id),
    'bookings_count', (select count(*) from public.artist_bookings b where b.artist_id = a.id and b.status = 'confirmed'),
    'verified', a.verified, 'status', a.status, 'travels', a.travels, 'equipment', a.equipment,
    'available_days', to_jsonb(a.available_days),
    'booked_dates', coalesce((
      select jsonb_agg(distinct to_char(b.date at time zone 'Asia/Kolkata', 'YYYY-MM-DD'))
      from public.artist_bookings b where b.artist_id = a.id and b.status = 'confirmed' and b.date > now()
    ), '[]'::jsonb),
    'reviews', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', case when private.is_connected(viewer, r.author_id) then p.first_name else upper(left(p.first_name, 1)) || '.' end,
        'rating', r.rating, 'body', r.body, 'created_at', r.created_at) order by r.created_at desc)
      from (select * from public.artist_reviews where artist_id = a.id order by created_at desc limit 20) r
      join public.profiles p on p.id = r.author_id
    ), '[]'::jsonb),
    'is_mine', a.user_id = viewer
  )
$$;

create or replace function public.artists_list(kind text default 'All')
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.artist_json(a, auth.uid())), '[]'::jsonb)
  from (
    select a from public.artists a
    where a.status = 'live' and (artists_list.kind is null or artists_list.kind = 'All' or a.kind = artists_list.kind)
      and not private.is_blocked(auth.uid(), a.user_id)
    order by a.verified desc, a.created_at desc
    limit 100
  ) x(a)
$$;

create or replace function public.artist_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  a public.artists;
begin
  select * into a from public.artists x where x.id = artist_detail.id;
  if a.id is null or (a.status <> 'live' and a.user_id <> auth.uid()) or private.is_blocked(auth.uid(), a.user_id) then
    raise exception 'not_found';
  end if;
  return private.artist_json(a, auth.uid());
end $$;

create or replace function private.booking_json(b public.artist_bookings, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id,
    'artist', jsonb_build_object('id', a.id, 'stage_name', a.stage_name, 'kind', a.kind, 'cover', a.photos[1]),
    'package', b.package, 'date', b.date, 'event_type', b.event_type, 'place', b.place, 'guests', b.guests,
    'notes', b.notes, 'status', b.status, 'total', b.total, 'fee', b.fee,
    'client', jsonb_build_object(
      'id', p.id,
      'name', case when private.is_connected(viewer, p.id) then p.first_name else upper(left(p.first_name, 1)) || '.' end,
      'is_initial', not private.is_connected(viewer, p.id)),
    'created_at', b.created_at,
    -- Booking-shaped fields so it sits in "Your plans"
    'kind', 'artist', 'ref_id', a.id, 'title', a.stage_name, 'subtitle', (b.package->>'name') || ' · ' || b.event_type,
    'image', a.photos[1], 'when', b.date, 'package_name', b.package->>'name', 'discount', 0,
    'code', upper(left(replace(b.id::text, '-', ''), 6))
  )
  from public.artists a, public.profiles p where a.id = b.artist_id and p.id = b.client_id
$$;

/** Circle's fee on artist bookings, paid by the person booking */
create or replace function private.stage_fee(amount int)
returns int language sql immutable as $$ select round(amount * 0.05)::int $$;

create or replace function public.artist_book(
  artist_id uuid, package_id text, date timestamptz, event_type text, place text, guests int, notes text
)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  a public.artists;
  pkg jsonb;
  b public.artist_bookings;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into a from public.artists x where x.id = artist_book.artist_id and x.status = 'live';
  if a.id is null or private.is_blocked(me, a.user_id) then raise exception 'not_found'; end if;
  if a.user_id = me then raise exception 'cannot_book_yourself'; end if;
  select p into pkg from jsonb_array_elements(a.packages) p where p->>'id' = artist_book.package_id;
  if pkg is null then raise exception 'not_found'; end if;
  if artist_book.date < now() then raise exception 'in_the_past'; end if;
  if exists (select 1 from public.artist_bookings x where x.artist_id = a.id and x.status = 'confirmed'
             and (x.date at time zone 'Asia/Kolkata')::date = (artist_book.date at time zone 'Asia/Kolkata')::date) then
    raise exception 'date_taken';
  end if;
  if (select count(*) from public.artist_bookings x where x.client_id = me and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;

  insert into public.artist_bookings (artist_id, client_id, package, date, event_type, place, guests, notes, total, fee)
  values (a.id, me, pkg, artist_book.date, artist_book.event_type, left(trim(artist_book.place), 80), artist_book.guests,
          left(trim(coalesce(artist_book.notes, '')), 300),
          (pkg->>'price')::int + private.stage_fee((pkg->>'price')::int), private.stage_fee((pkg->>'price')::int))
  returning * into b;

  perform private.notify(a.user_id, 'New booking request',
    b.event_type || ' on ' || to_char(b.date at time zone 'Asia/Kolkata', 'Dy DD Mon') || ' · ' || (pkg->>'name'), '/stage');
  return private.booking_json(b, me);
end $$;

create or replace function public.stage_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  a public.artists;
begin
  select * into a from public.artists where user_id = me;
  if a.id is null then
    return jsonb_build_object('artist', null, 'requests', '[]'::jsonb, 'upcoming', '[]'::jsonb, 'earnings_month', 0, 'profile_views_week', 0);
  end if;
  return jsonb_build_object(
    'artist', private.artist_json(a, me),
    'requests', coalesce((select jsonb_agg(private.booking_json(b, me) order by b.date)
      from public.artist_bookings b where b.artist_id = a.id and b.status = 'requested' and b.date > now()), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(private.booking_json(b, me) order by b.date)
      from public.artist_bookings b where b.artist_id = a.id and b.status = 'confirmed' and b.date > now()), '[]'::jsonb),
    'earnings_month', coalesce((select sum((b.package->>'price')::int) from public.artist_bookings b
      where b.artist_id = a.id and b.status = 'confirmed' and date_trunc('month', b.date) = date_trunc('month', now())), 0),
    'profile_views_week', 0
  );
end $$;

create or replace function public.stage_save(
  stage_name text, kind text, tags text[], city text, bio text, photos text[], links jsonb, packages jsonb,
  travels boolean, equipment boolean, available_days int[]
)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  a public.artists;
  clean_packages jsonb;
  clean_links jsonb;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from unnest(stage_save.photos) p where p not like me::text || '/%' and p not like 'http%') then raise exception 'invalid_media'; end if;

  select jsonb_agg(jsonb_build_object(
           'id', coalesce(p->>'id', gen_random_uuid()::text),
           'name', left(trim(p->>'name'), 40),
           'duration', left(coalesce(nullif(trim(p->>'duration'), ''), '2 hours'), 20),
           'price', greatest((p->>'price')::int, 0),
           'description', left(coalesce(p->>'description', ''), 120)))
  into clean_packages
  from jsonb_array_elements(coalesce(stage_save.packages, '[]'::jsonb)) p
  where coalesce(trim(p->>'name'), '') <> '' and (p->>'price')::int > 0;
  if clean_packages is null then raise exception 'package_required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', gen_random_uuid(),
           'title', coalesce(nullif(trim(l->>'title'), ''), split_part(regexp_replace(l->>'url', '^https?://', ''), '/', 1)),
           'url', l->>'url',
           'kind', case when l->>'url' ~ 'spotify\.com' then 'spotify' when l->>'url' ~ 'youtu\.?be' then 'youtube'
                        when l->>'url' ~ 'instagram\.com' then 'instagram' else 'link' end)), '[]'::jsonb)
  into clean_links
  from jsonb_array_elements(coalesce(stage_save.links, '[]'::jsonb)) l
  where l->>'url' ~ '^https?://';

  insert into public.artists (user_id, stage_name, kind, tags, city, bio, photos, links, packages, travels, equipment, available_days)
  values (me, trim(stage_save.stage_name), stage_save.kind, coalesce(stage_save.tags[1:6], '{}'), trim(coalesce(stage_save.city, '')),
          left(trim(coalesce(stage_save.bio, '')), 400), stage_save.photos, clean_links, clean_packages,
          coalesce(stage_save.travels, true), coalesce(stage_save.equipment, false), coalesce(stage_save.available_days, '{5,6}'))
  on conflict (user_id) do update set
    stage_name = excluded.stage_name, kind = excluded.kind, tags = excluded.tags, city = excluded.city, bio = excluded.bio,
    photos = excluded.photos, links = excluded.links, packages = excluded.packages, travels = excluded.travels,
    equipment = excluded.equipment, available_days = excluded.available_days, updated_at = now()
  returning * into a;
  return private.artist_json(a, me);
end $$;

create or replace function public.stage_respond(booking_id uuid, accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  b public.artist_bookings;
  a public.artists;
begin
  select * into b from public.artist_bookings x where x.id = stage_respond.booking_id for update;
  select * into a from public.artists x where x.id = b.artist_id;
  if b.id is null or a.user_id <> me or b.status <> 'requested' then raise exception 'not_found'; end if;
  update public.artist_bookings set status = case when stage_respond.accept then 'confirmed' else 'declined' end
  where artist_bookings.id = b.id returning * into b;
  if stage_respond.accept then
    perform private.notify(b.client_id, a.stage_name || ' confirmed',
      (b.package->>'name') || ' for your ' || lower(b.event_type) || ' on ' || to_char(b.date at time zone 'Asia/Kolkata', 'Dy DD Mon') || '.',
      '/artists/' || a.id, null);
  end if;
  return private.booking_json(b, me);
end $$;

-- Artist photos are a public storefront
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('artist-media', 'artist-media', true, 15728640, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;
create policy "artist-media: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'artist-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "artist-media: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'artist-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────
-- Privileges
-- ─────────────────────────────────────────────────────────────
revoke all on function private.notify(uuid, text, text, text, text) from public, anon, authenticated;

do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'notifications', 'mark_notifications_read',
        'plusone_board', 'plusone_detail', 'plusone_create', 'plusone_volunteer', 'plusone_withdraw', 'plusone_pick', 'plusone_cancel',
        'artists_list', 'artist_detail', 'artist_book', 'stage_dashboard', 'stage_save', 'stage_respond'
      )
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    execute format('grant execute on function %s to authenticated', fn.sig);
  end loop;
end $$;
