-- Home tab on the real database: the scene (places within a radius and who's checked in there),
-- where your squad is tonight, requests both ways, and taking back a request you sent.
-- Shapes match src/types/scene.ts. Venues are public places, so their distance is exact;
-- people only ever get the place they're checked in at, never coordinates.

create or replace function private.first_photo(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select storage_path from public.profile_photos
  where user_id = uid and moderation_status = 'approved'
  order by position
  limit 1
$$;

create or replace function private.place_kind(category text)
returns text language sql immutable as $$
  select case category
    when 'bar' then 'bar'
    when 'lounge' then 'bar'
    when 'restaurant' then 'restaurant'
    when 'cafe' then 'cafe'
    else 'club'
  end
$$;

-- Live, visible presences (same rules as venue mode)
create or replace function private.visible_presence(viewer uuid)
returns table (user_id uuid, venue_id uuid, entered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select vp.user_id, vp.venue_id, vp.entered_at
  from public.venue_presence vp
  join public.profiles p on p.id = vp.user_id
  where vp.status = 'here'
    and vp.last_seen_at > now() - interval '15 minutes' and vp.expires_at > now()
    and p.show_at_venues and not p.ghost_mode and p.onboarding_completed
    and not private.is_blocked(viewer, vp.user_id)
$$;

create or replace function public.scene_places(radius_m int default 5000)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
-- venues has a radius_m column too
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  my_loc extensions.geography;
  my_gender text;
  first_gender text;
  result jsonb;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select l.geog into my_loc from public.user_locations l where l.user_id = me;
  if my_loc is null then return '[]'::jsonb; end if;

  radius_m := least(greatest(coalesce(radius_m, 5000), 1000), 25000);
  select gender into my_gender from public.profiles where id = me;
  first_gender := case my_gender when 'man' then 'woman' when 'woman' then 'man' end;

  with here as (
    select pr.venue_id, pr.entered_at, p.id, p.first_name, p.dob, p.gender,
      private.is_connected(me, p.id) as connected
    from private.visible_presence(me) pr
    join public.profiles p on p.id = pr.user_id
    where pr.user_id <> me
  ), places as (
    select v.*, st_distance(v.geog, my_loc) as dist
    from public.venues v
    where st_dwithin(v.geog, my_loc, radius_m)
      and exists (select 1 from here h where h.venue_id = v.id)
  )
  select coalesce(jsonb_agg(place order by (place->>'here')::int desc, (place->>'distance_m')::int), '[]'::jsonb)
  into result
  from (
    select jsonb_build_object(
      'id', pl.id,
      'name', pl.name,
      'kind', private.place_kind(pl.category),
      'area', coalesce(pl.address, pl.city, ''),
      'image', '',
      'distance_m', round(pl.dist / 10) * 10,
      'vibe', '',
      'open_until', null,
      'here', (select count(*) from here h where h.venue_id = pl.id),
      'women', (select count(*) from here h where h.venue_id = pl.id and h.gender = 'woman'),
      'men', (select count(*) from here h where h.venue_id = pl.id and h.gender = 'man'),
      'squad_here', (select count(*) from here h where h.venue_id = pl.id and h.connected),
      'first_gender', first_gender,
      'people', coalesce((
        select jsonb_agg(person order by (person->>'connected')::boolean desc,
                                         (person->>'gender' = first_gender) desc,
                                         (person->>'compatibility')::int desc)
        from (
          select jsonb_build_object(
            'user_id', h.id,
            'initial', upper(left(h.first_name, 1)),
            'first_name', case when h.connected then h.first_name end,
            'photo', private.first_photo(h.id),
            'age', private.age_of(h.dob),
            'gender', coalesce(h.gender, 'nonbinary'),
            'compatibility', private.compatibility(me, h.id),
            'badges', private.badges_json(h.id, 2),
            'here_min', greatest(1, floor(extract(epoch from now() - h.entered_at) / 60))::int,
            'connected', h.connected,
            'request_state', private.request_state(me, h.id),
            'incoming_request_id', (
              select r.id from public.requests r
              where r.from_user = h.id and r.to_user = me and r.status = 'pending'
                and r.created_at > now() - interval '7 days'
            )
          ) as person
          from here h
          where h.venue_id = pl.id
        ) ppl
      ), '[]'::jsonb)
    ) as place
    from places pl
  ) s;

  return result;
end $$;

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
        and not private.is_blocked(me, p.id)
    ) s
  ), '[]'::jsonb);
end $$;

create or replace function private.request_card(viewer uuid, other uuid, venue uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user_id', p.id,
    'initial', upper(left(p.first_name, 1)),
    'first_name', case when private.is_connected(viewer, p.id) then p.first_name end,
    'photo', private.first_photo(p.id),
    'age', private.age_of(p.dob),
    'badges', private.badges_json(p.id, 3),
    'compatibility', private.compatibility(viewer, p.id),
    'place_name', (select name from public.venues where id = venue)
  )
  from public.profiles p where p.id = other
$$;

create or replace function public.requests_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(
        private.request_card(me, r.from_user, r.venue_id)
          || jsonb_build_object('id', r.id, 'note', r.note, 'created_at', r.created_at)
        order by r.created_at desc)
      from public.requests r
      where r.to_user = me and r.status = 'pending'
        and r.created_at > now() - interval '7 days'
        and not private.is_blocked(me, r.from_user)
    ), '[]'::jsonb),
    -- Declines stay silent: the sender sees "pending" until the request would have expired (§9)
    'sent', coalesce((
      select jsonb_agg(
        private.request_card(me, r.to_user, r.venue_id)
          || jsonb_build_object(
            'status', case when r.status = 'accepted' then 'accepted' else 'pending' end,
            'at', coalesce(r.responded_at, r.created_at),
            'conversation_id', case when r.status = 'accepted' then (
              select cv.id from public.conversations cv
              join public.connections k on k.id = cv.connection_id
              where k.user_a = least(me, r.to_user) and k.user_b = greatest(me, r.to_user)
            ) end
          )
        order by coalesce(r.responded_at, r.created_at) desc)
      from public.requests r
      where r.from_user = me
        and not private.is_blocked(me, r.to_user)
        and (
          (r.status in ('pending', 'declined') and r.created_at > now() - interval '7 days')
          or (r.status = 'accepted' and private.is_connected(me, r.to_user))
        )
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.cancel_request(target_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  delete from public.requests
  where from_user = me and to_user = target_user and status in ('pending', 'declined');
end $$;

-- Nearby now carries the first approved photo, like the limited profile view (migration 0009).
-- The return type changes, so it has to be dropped first.
drop function if exists public.nearby_people(int);
create function public.nearby_people(radius_m int default 5000)
returns table (
  user_id uuid,
  initial text,
  age int,
  badges jsonb,
  compatibility int,
  distance_band text,
  active_now boolean,
  request_state text,
  photo_path text
)
language plpgsql stable security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  my_loc extensions.geography;
  my_gender text;
  my_pref text[];
  max_radius int;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  select l.geog into my_loc from public.user_locations l where l.user_id = me;
  if my_loc is null then return; end if;

  select p.gender, p.interested_in, case when p.plan = 'black' then 50000 else 25000 end
  into my_gender, my_pref, max_radius
  from public.profiles p where p.id = me;

  radius_m := least(greatest(coalesce(radius_m, 5000), 1000), max_radius);

  return query
  with candidates as (
    select p.id, p.first_name, p.dob, l.updated_at, st_distance(l.geog, my_loc) as dist
    from public.user_locations l
    join public.profiles p on p.id = l.user_id
    where st_dwithin(l.geog, my_loc, radius_m)
      and l.updated_at > now() - interval '30 minutes'
      and l.user_id <> me
      and p.onboarding_completed
      and not p.ghost_mode
      and private.wants(my_pref, p.gender)
      and private.wants(p.interested_in, my_gender)
      and not private.is_blocked(me, p.id)
      and not private.is_connected(me, p.id)
    limit 200
  ), scored as (
    select c.*,
      private.compatibility(me, c.id) as score,
      (select count(*) from public.user_badges ub where ub.user_id = c.id and ub.status = 'verified') as badge_count
    from candidates c
  )
  select
    s.id,
    upper(left(s.first_name, 1)),
    private.age_of(s.dob),
    private.badges_json(s.id, 3),
    s.score,
    private.distance_band(private.jittered(s.dist, me, s.id)),
    s.updated_at > now() - interval '5 minutes',
    private.request_state(me, s.id),
    private.first_photo(s.id)
  from scored s
  order by s.score desc, s.dist asc, s.badge_count desc;
end $$;

revoke all on function private.first_photo(uuid), private.place_kind(text), private.visible_presence(uuid),
  private.request_card(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.scene_places(int), public.squad_radar(), public.requests_overview(),
  public.cancel_request(uuid), public.nearby_people(int) from public, anon;
grant execute on function public.scene_places(int), public.squad_radar(), public.requests_overview(),
  public.cancel_request(uuid), public.nearby_people(int) to authenticated;
