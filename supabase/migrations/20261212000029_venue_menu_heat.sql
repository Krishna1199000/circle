-- Venue pages: the menu (owners edit it in Club admin), upcoming nights with who's going, and a
-- "heat" score per place so Explore can put what's busy on Circle first.

-- ── Menu ─────────────────────────────────────────────────────
-- signature = the club's own pick ("Best sellers"), shown first on the venue page.
create table if not exists public.venue_menu_items (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues (id) on delete cascade,
  section     text not null default '' check (char_length(section) <= 30),
  name        text not null check (char_length(name) between 1 and 60),
  price       int check (price between 0 and 1000000),
  note        text not null default '' check (char_length(note) <= 120),
  signature   boolean not null default false,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists venue_menu_items_venue on public.venue_menu_items (venue_id, position);
alter table public.venue_menu_items enable row level security;
-- No policies: read through venue_extras(), written through club_save_menu().

-- Owners and managers replace the whole menu in one go (up to 150 items).
create or replace function public.club_save_menu(venue uuid, items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not private.club_role_ok(me, club_save_menu.venue, true) then raise exception 'forbidden'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 150 then raise exception 'invalid_menu'; end if;

  delete from public.venue_menu_items m where m.venue_id = club_save_menu.venue;
  insert into public.venue_menu_items (venue_id, section, name, price, note, signature, position)
  select club_save_menu.venue,
         left(trim(coalesce(i->>'section', '')), 30),
         left(trim(i->>'name'), 60),
         case when coalesce(i->>'price', '') ~ '^\d{1,7}$' then least((i->>'price')::int, 1000000) end,
         left(trim(coalesce(i->>'note', '')), 120),
         coalesce((i->>'signature')::boolean, false),
         (ord - 1)::int
  from jsonb_array_elements(items) with ordinality as t(i, ord)
  where char_length(trim(coalesce(i->>'name', ''))) between 1 and 60;

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'section', m.section, 'name', m.name, 'price', m.price, 'note', m.note, 'signature', m.signature) order by m.position)
    from public.venue_menu_items m where m.venue_id = club_save_menu.venue
  ), '[]'::jsonb);
end $$;
grant execute on function public.club_save_menu(uuid, jsonb) to authenticated;

-- ── Who's going ──────────────────────────────────────────────
-- Faces only for people in your Circle (photos stay private before a connection); everyone else is a number.
create or replace function private.friend_faces(viewer uuid, uids uuid[], max_n int default 6)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'first_name', p.first_name, 'photo', private.first_photo(p.id))), '[]'::jsonb)
  from (
    select distinct u from unnest(uids) as u
    where u <> viewer and private.is_connected(viewer, u) and not private.is_blocked(viewer, u)
    limit max_n
  ) f
  join public.profiles p on p.id = f.u
$$;

-- Everything the venue page adds on top of the place itself. Either id works: our venues row, or the
-- Google place id (plans made from Explore are filed under that).
create or replace function public.venue_extras(venue uuid default null, place text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  vid uuid := venue;
  pid text := nullif(trim(coalesce(place, '')), '');
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if vid is null and pid is not null then
    select v.id into vid from public.venues v where v.place_provider_id = 'google:' || pid;
  end if;
  if pid is null and vid is not null then
    select substr(v.place_provider_id, 8) into pid from public.venues v where v.id = vid and v.place_provider_id like 'google:%';
  end if;

  return jsonb_build_object(
    'venue_id', vid,
    'can_edit', vid is not null and private.club_role_ok(me, vid, true),
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'section', m.section, 'name', m.name, 'price', m.price, 'note', m.note, 'signature', m.signature)
                       order by m.signature desc, m.position)
      from public.venue_menu_items m where m.venue_id = vid
    ), '[]'::jsonb),
    'nights', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'title', n.title, 'lineup', n.lineup, 'image', n.image, 'starts_at', n.starts_at, 'ends_at', n.ends_at,
        'from_price', (select min(e.price) from public.night_entries e where e.night_id = n.id),
        'going', (select coalesce(sum(b.guests), 0) from public.club_bookings b where b.night_id = n.id and b.status = 'confirmed'),
        'friends', private.friend_faces(me, array(select b.user_id from public.club_bookings b where b.night_id = n.id and b.status = 'confirmed'))
      ) order by n.starts_at)
      from public.club_nights n
      where n.venue_id = vid and n.status = 'live' and n.ends_at > now() and n.starts_at < now() + interval '30 days'
    ), '[]'::jsonb),
    'going', (
      with g as (
        select p.user_id, (p.starts_at at time zone 'Asia/Kolkata')::date as day
        from public.plans p
        where pid is not null and p.ref_id = pid and p.status <> 'cancelled'
          and p.starts_at > now() - interval '6 hours' and p.starts_at < now() + interval '14 days'
          and not private.is_blocked(me, p.user_id)
      )
      select jsonb_build_object(
        'total', (select count(distinct user_id) from g),
        'friends', private.friend_faces(me, array(select user_id from g)),
        'days', coalesce((
          select jsonb_agg(jsonb_build_object('day', d.day, 'count', d.n) order by d.day)
          from (select day, count(distinct user_id) as n from g group by day) d
        ), '[]'::jsonb)
      )
    )
  );
end $$;
grant execute on function public.venue_extras(uuid, text) to authenticated;

-- ── Heat (for the API server only) ───────────────────────────
-- Plans and check-ins per Google place over the last two weeks: Explore's "busy on Circle" signal.
create or replace function public.place_heat()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(pid, n), '{}'::jsonb)
  from (
    select pid, count(*)::int as n
    from (
      select p.ref_id as pid
      from public.plans p
      where p.created_at > now() - interval '14 days' and p.status <> 'cancelled'
        and p.kind in ('club', 'dining', 'outdoor', 'celebration')
      union all
      select substr(v.place_provider_id, 8)
      from public.venue_presence vp join public.venues v on v.id = vp.venue_id
      where vp.entered_at > now() - interval '14 days' and v.place_provider_id like 'google:%'
      union all
      select substr(v.place_provider_id, 8)
      from public.checkins c join public.venues v on v.id = c.venue_id
      where c.created_at > now() - interval '14 days' and c.status = 'verified' and v.place_provider_id like 'google:%'
    ) x
    group by pid
    order by n desc
    limit 500
  ) y
$$;
revoke all on function public.place_heat() from public, anon, authenticated;
grant execute on function public.place_heat() to service_role;

create index if not exists plans_ref on public.plans (ref_id, starts_at) where status <> 'cancelled';
