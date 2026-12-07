-- Venues still on a plain circle, for server/geofences.js to outline from OpenStreetMap buildings.
-- Nightlife first (that's where "who's here" matters most). Service role only.
create or replace function public.venues_needing_outline(max_rows int default 50)
returns table (id uuid, name text, category text, lat double precision, lng double precision)
language sql stable security definer set search_path = public, extensions as $$
  select v.id, v.name, v.category,
    st_y(coalesce(v.checkin_point, v.geog)::geometry), st_x(coalesce(v.checkin_point, v.geog)::geometry)
  from public.venues v
  where v.geofence is null
  order by case v.category when 'club' then 0 when 'lounge' then 1 when 'bar' then 2 else 3 end, v.created_at
  limit greatest(1, least(max_rows, 500))
$$;
revoke all on function public.venues_needing_outline(int) from public, anon, authenticated;
grant execute on function public.venues_needing_outline(int) to service_role;
