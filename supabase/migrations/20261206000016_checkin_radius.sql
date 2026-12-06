-- Check-ins measured against each venue's real size instead of a fixed 3 m (phone GPS is ±5–20 m indoors,
-- so 3 m turned away people standing inside). Every venue has radius_m (club 60, bar 40, restaurant 35,
-- cafe 25 from Google sync; 50 by default). The places list and the server-side evidence now carry it.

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
        coalesce(v.radius_m, 50) as radius_m,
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
    'radius_m', coalesce(v.radius_m, 50),
    'code_match', code <> '' and (
      code = v.checkin_code
      or (code = v.checkin_code_prev and v.checkin_code_rotated_at > now() - interval '6 hours')
    ),
    'highlight', private.highlight_title(private.highlight_category(v.category))
  );
end $$;
