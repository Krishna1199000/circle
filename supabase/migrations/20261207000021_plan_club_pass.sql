-- Plans made by booking a club night on Circle point at their pass (club_bookings), so "Your plans"
-- opens the rotating-QR pass instead of the generic ticket.
create or replace function private.plan_json(b public.plans)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', b.id, 'kind', b.kind, 'ref_id', b.ref_id, 'title', b.title, 'subtitle', b.subtitle, 'image', b.image,
    'when', b.starts_at, 'guests', b.guests, 'package_name', b.package_name, 'total', b.total, 'discount', 0,
    'code', b.code, 'status', b.status, 'created_at', b.created_at,
    'club_booking', b.details->>'club_booking'
  )
$$;
