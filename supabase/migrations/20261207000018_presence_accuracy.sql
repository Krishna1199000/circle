-- "Who's here" that holds up in a real club.
--
-- 1. A visit no longer ends because the phone went quiet. Phones don't report while Circle is closed, so
--    silence isn't evidence of leaving: a visit lasts until a fix clearly outside the venue, a fix inside
--    another venue, or 2 hours without any fix (3 h cap per stretch, refreshed while there).
-- 2. Overlapping venues: every candidate is scored (drawn outline > inside the circle > GPS margin) and the
--    best match wins, instead of "nearest centre".
-- 3. More ways in, strongest first: door scan (club pass) > photo check-in > "I'm here" tap (needs a fresh
--    accurate fix inside) > GPS dwell (two accurate fixes inside, 10+ min apart).
-- 4. Outlines: venues can carry a real building outline (server/geofences.js fills it from OpenStreetMap).

alter table public.venue_presence add column source text not null default 'gps'
  check (source in ('gps', 'tap', 'checkin', 'door'));
alter table public.venues add column geofence_source text check (geofence_source in ('osm', 'manual'));

-- ── Matching a fix to a venue ────────────────────────────────
-- Lower is better; null = not at this venue. acc = the fix's accuracy in metres.
create or replace function private.venue_match(v public.venues, pt extensions.geography, acc real)
returns double precision language sql stable set search_path = public, extensions as $$
  select case
    when v.geofence is not null then
      case
        when st_covers(v.geofence, pt) then 0.0
        when st_dwithin(v.geofence, pt, least(coalesce(acc, 50), 15)) then 1.0 + st_distance(v.geofence, pt) / 15.0
      end
    else
      case
        when st_dwithin(coalesce(v.checkin_point, v.geog), pt, coalesce(v.radius_m, 50))
          then 0.5 + 0.5 * st_distance(coalesce(v.checkin_point, v.geog), pt) / greatest(coalesce(v.radius_m, 50), 1)
        when st_dwithin(coalesce(v.checkin_point, v.geog), pt, coalesce(v.radius_m, 50) + least(coalesce(acc, 50), 20))
          then 1.5 + (st_distance(coalesce(v.checkin_point, v.geog), pt) - coalesce(v.radius_m, 50)) / 20.0
      end
  end
$$;

create or replace function private.best_venue(pt extensions.geography, acc real)
returns uuid language sql stable set search_path = public, extensions as $$
  select v.id from public.venues v
  where st_dwithin(v.geog, pt, 400) and private.venue_match(v, pt, acc) is not null
  order by private.venue_match(v, pt, acc), st_distance(v.geog, pt)
  limit 1
$$;

-- Start or refresh a visit. A stronger source upgrades the visit; any other open visit ends.
create or replace function private.set_presence(uid uuid, venue uuid, src text)
returns void language plpgsql security definer set search_path = public as $$
declare
  rank_of constant jsonb := '{"gps": 1, "tap": 2, "checkin": 3, "door": 4}';
  pid uuid;
begin
  update public.venue_presence set status = 'left'
  where user_id = uid and status = 'here'
    and (venue_id <> venue or expires_at < now() or last_seen_at < now() - interval '2 hours');

  update public.venue_presence
  set last_seen_at = now(), expires_at = now() + interval '3 hours',
      source = case when (rank_of->>src)::int > (rank_of->>source)::int then src else source end
  where user_id = uid and venue_id = venue and status = 'here'
  returning id into pid;

  if pid is null then
    insert into public.venue_presence (user_id, venue_id, source) values (uid, venue, src);
  end if;
end $$;

-- ── Live presence: 2 hours of silence instead of 15 minutes ──
create or replace function private.present_venue(uid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select venue_id from public.venue_presence
  where user_id = uid and status = 'here'
    and last_seen_at > now() - interval '2 hours' and expires_at > now()
  order by last_seen_at desc
  limit 1
$$;

create or replace function private.visible_presence(viewer uuid)
returns table (user_id uuid, venue_id uuid, entered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select vp.user_id, vp.venue_id, vp.entered_at
  from public.venue_presence vp
  join public.profiles p on p.id = vp.user_id
  where vp.status = 'here'
    and vp.last_seen_at > now() - interval '2 hours' and vp.expires_at > now()
    and p.show_at_venues and not p.ghost_mode and p.onboarding_completed
    and not private.is_blocked(viewer, vp.user_id)
$$;

create or replace function public.current_venue()
returns table (venue_id uuid, name text, category text, people_here int)
language sql stable security definer set search_path = public as $$
  select v.id, v.name, v.category,
    (select count(*)::int
     from public.venue_presence vp
     join public.profiles p on p.id = vp.user_id
     where vp.venue_id = v.id and vp.status = 'here'
       and vp.last_seen_at > now() - interval '2 hours' and vp.expires_at > now()
       and vp.user_id <> auth.uid()
       and p.show_at_venues and not p.ghost_mode and p.onboarding_completed
       and not private.is_blocked(auth.uid(), vp.user_id))
  from public.venues v
  where v.id = private.present_venue(auth.uid())
$$;

create or replace function public.venue_people(target_venue uuid)
returns table (
  user_id uuid,
  first_name text,
  age int,
  badges jsonb,
  compatibility int,
  connected boolean,
  request_state text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  -- You only see who's here if you're here too
  if private.present_venue(me) is distinct from target_venue then
    raise exception 'not_at_venue';
  end if;

  return query
  select p.id, p.first_name, private.age_of(p.dob), private.badges_json(p.id, 3),
    private.compatibility(me, p.id), private.is_connected(me, p.id), private.request_state(me, p.id)
  from public.venue_presence vp
  join public.profiles p on p.id = vp.user_id
  where vp.venue_id = target_venue and vp.status = 'here'
    and vp.last_seen_at > now() - interval '2 hours' and vp.expires_at > now()
    and vp.user_id <> me
    and p.show_at_venues and not p.ghost_mode and p.onboarding_completed
    and not private.is_blocked(me, p.id)
  -- Your Circle first, then best match
  order by 6 desc, 5 desc;
end $$;

-- ── Location updates ─────────────────────────────────────────
create or replace function public.update_location(lat double precision, lng double precision, accuracy real, mocked boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  pt extensions.geography := st_setsrid(st_makepoint(lng, lat), 4326)::extensions.geography;
  acc real := coalesce(accuracy, 999);
  fake boolean := coalesce(mocked, false);
  cur public.venue_presence;
  cur_v public.venues;
  best uuid;
  v public.venues;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if lat not between -90 and 90 or lng not between -180 and 180 then raise exception 'invalid_location'; end if;

  insert into public.user_locations (user_id, geog, accuracy_m, is_mocked, updated_at)
  values (me, pt, acc, fake, now())
  on conflict (user_id) do update
    set geog = excluded.geog, accuracy_m = excluded.accuracy_m, is_mocked = excluded.is_mocked, updated_at = now();

  insert into public.location_pings (user_id, geog, accuracy_m, is_mocked) values (me, pt, acc, fake);

  -- Visits that ran out
  update public.venue_presence set status = 'left'
  where user_id = me and status = 'here' and (expires_at < now() or last_seen_at < now() - interval '2 hours');

  -- Mock locations never start, extend or end a visit (§7.1)
  if fake then return; end if;

  select * into cur from public.venue_presence where user_id = me and status = 'here' limit 1;

  -- Clear evidence of leaving: even a rough fix that can't be inside (outside by more than its error + 75 m)
  if cur.id is not null then
    select * into cur_v from public.venues where id = cur.venue_id;
    if st_distance(coalesce(cur_v.checkin_point, cur_v.geog), pt) - least(acc, 1000) > coalesce(cur_v.radius_m, 50) + 75 then
      update public.venue_presence set status = 'left' where id = cur.id;
      cur.id := null;
    end if;
  end if;

  -- Starting or extending a visit needs an accurate fix
  if acc > 50 then return; end if;

  best := private.best_venue(pt, acc);

  if cur.id is not null then
    if best = cur.venue_id then
      update public.venue_presence set last_seen_at = now(), expires_at = now() + interval '3 hours' where id = cur.id;
      return;
    end if;
    -- Just outside (smoking area, GPS drift): the visit carries on untouched
    if best is null then return; end if;
    -- Inside somewhere else now: that visit is over; the new one starts after its own dwell
    update public.venue_presence set status = 'left' where id = cur.id;
  end if;

  if best is null then return; end if;
  select * into v from public.venues where id = best;

  -- Dwell ≥ 10 min: an earlier accurate, real fix at this venue 10–90 min ago
  if exists (
    select 1 from public.location_pings lp
    where lp.user_id = me and not lp.is_mocked and lp.accuracy_m <= 50
      and lp.recorded_at between now() - interval '90 minutes' and now() - interval '10 minutes'
      and private.venue_match(v, lp.geog, lp.accuracy_m) is not null
  ) then
    perform private.set_presence(me, v.id, 'gps');
  end if;
end $$;

-- ── "Are you at Soho House?" ─────────────────────────────────
-- Not checked in yet, but your latest accurate fix (last 10 min) is inside a venue: offer a one-tap "I'm here".
create or replace function public.venue_suggestion()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  lp public.location_pings;
  best uuid;
  v public.venues;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if private.present_venue(me) is not null then return null; end if;
  select * into lp from public.location_pings x
  where x.user_id = me and x.recorded_at > now() - interval '10 minutes'
  order by x.recorded_at desc limit 1;
  if lp.id is null or lp.is_mocked or lp.accuracy_m > 50 then return null; end if;
  best := private.best_venue(lp.geog, lp.accuracy_m);
  if best is null then return null; end if;
  select * into v from public.venues where id = best;
  return jsonb_build_object(
    'venue_id', v.id, 'name', v.name, 'category', v.category,
    'people_here', (select count(*) from private.visible_presence(me) x where x.venue_id = v.id and x.user_id <> me)
  );
end $$;

create or replace function public.confirm_here(venue uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  v public.venues;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into v from public.venues where id = confirm_here.venue;
  if v.id is null then raise exception 'not_found'; end if;
  if not exists (
    select 1 from public.location_pings lp
    where lp.user_id = me and lp.recorded_at > now() - interval '10 minutes'
      and not lp.is_mocked and lp.accuracy_m <= 50
      and private.venue_match(v, lp.geog, lp.accuracy_m) is not null
  ) then
    raise exception 'not_at_venue';
  end if;
  perform private.set_presence(me, v.id, 'tap');
  return true;
end $$;

-- ── A photo check-in puts you at the venue too ──────────────
create or replace function public.record_checkin(
  p_user uuid, p_venue uuid, p_badge uuid, p_status text, p_proof_path text, p_distance numeric, p_code_match boolean
)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.checkins (user_id, venue_id, badge_id, status, proof_path, distance_m, code_match)
  values (p_user, p_venue, p_badge, p_status, p_proof_path, p_distance, p_code_match);
  if p_status in ('verified', 'pending') then
    perform private.set_presence(p_user, p_venue, 'checkin');
  end if;
end $$;

-- ── Outlines from the server (service role only) ─────────────
-- geojson: a Polygon in lng/lat. Buffered a little for GPS error at the walls.
create or replace function public.set_venue_geofence(venue uuid, geojson text, buffer_m int default 8, src text default 'osm')
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  shape extensions.geography;
begin
  shape := st_buffer(st_geomfromgeojson(geojson)::extensions.geography, greatest(0, least(buffer_m, 30)));
  if st_geometrytype(shape::extensions.geometry) <> 'ST_Polygon' then return false; end if;
  update public.venues set geofence = shape, geofence_source = src where id = set_venue_geofence.venue;
  return found;
end $$;

revoke all on function public.set_venue_geofence(uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.set_venue_geofence(uuid, text, int, text) to service_role;
revoke all on function public.record_checkin(uuid, uuid, uuid, text, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.record_checkin(uuid, uuid, uuid, text, text, numeric, boolean) to service_role;
revoke all on function public.venue_suggestion(), public.confirm_here(uuid) from public, anon;
grant execute on function public.venue_suggestion(), public.confirm_here(uuid) to authenticated;
