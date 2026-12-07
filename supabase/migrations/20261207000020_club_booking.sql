-- Club booking: entries (stag / couple / ladies / group / guest list) and tables on the club's floor map,
-- booked like cinema seats (hold 10 min → confirm), with a rotating QR pass scanned at the door.
--
-- Who runs it:
--   app_admins   Circle staff: every club, can add club staff.
--   club_staff   per club: owner / manager (nights, layout, bookings) and door (scan + admit).
-- Payment: pilot clubs take payment at the venue (pay_mode 'at_venue'); 'online' is reserved for Razorpay.
-- Everything goes through the RPCs below; the tables themselves have RLS on and no policies.

-- ── Who runs what ────────────────────────────────────────────
create table public.app_admins (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create table public.club_staff (
  venue_id    uuid not null references public.venues (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('owner', 'manager', 'door')),
  created_at  timestamptz not null default now(),
  primary key (venue_id, user_id)
);
create index club_staff_user on public.club_staff (user_id);

-- ── The floor ────────────────────────────────────────────────
-- Units are an abstract canvas (width × height); the app scales it to the screen.
-- shapes: the room itself, not bookable: [{id, kind: stage|dj|dancefloor|bar|entry|wall|label|lounge, x, y, w, h, label}]
create table public.club_layouts (
  venue_id    uuid primary key references public.venues (id) on delete cascade,
  width       int not null default 1000 check (width between 200 and 4000),
  height      int not null default 700 check (height between 200 and 4000),
  background  text check (background ~ '^https://'),
  shapes      jsonb not null default '[]'::jsonb check (jsonb_typeof(shapes) = 'array'),
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create table public.club_tables (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 12),
  kind        text not null default 'table' check (kind in ('table', 'booth', 'vip', 'bar')),
  zone        text not null default '' check (char_length(zone) <= 30),
  seats_min   int not null default 2 check (seats_min between 1 and 50),
  seats_max   int not null default 6 check (seats_max between 1 and 50),
  min_spend   int not null default 0 check (min_spend between 0 and 10000000),
  shape       text not null default 'rect' check (shape in ('rect', 'round')),
  x real not null, y real not null, w real not null check (w > 0), h real not null check (h > 0),
  rotation    real not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (seats_max >= seats_min)
);
create unique index club_tables_label on public.club_tables (venue_id, upper(label)) where active;

-- ── Nights ───────────────────────────────────────────────────
create table public.club_nights (
  id           uuid primary key default gen_random_uuid(),
  venue_id     uuid not null references public.venues (id) on delete cascade,
  title        text not null default '' check (char_length(title) <= 80),
  lineup       text not null default '' check (char_length(lineup) <= 200),
  notes        text not null default '' check (char_length(notes) <= 500),   -- dress code, age, house rules
  image        text check (image ~ '^https://'),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  deposit_pct  int not null default 0 check (deposit_pct between 0 and 100), -- of a table's minimum spend
  tables_open  boolean not null default true,
  status       text not null default 'live' check (status in ('draft', 'live', 'cancelled')),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours')
);
create index club_nights_venue on public.club_nights (venue_id, starts_at);

create table public.night_entries (
  id           uuid primary key default gen_random_uuid(),
  night_id     uuid not null references public.club_nights (id) on delete cascade,
  kind         text not null check (kind in ('stag', 'couple', 'ladies', 'group', 'guestlist')),
  label        text not null check (char_length(label) between 1 and 40),
  people       int not null check (people between 1 and 10),        -- people one entry lets in
  price        int not null default 0 check (price between 0 and 1000000),
  redeemable   boolean not null default false,                       -- cover redeemable against food & drinks
  quota        int not null check (quota between 0 and 5000),
  valid_until  timestamptz,                                          -- e.g. ladies free before 10:30 pm
  position     int not null default 0,
  created_at   timestamptz not null default now()
);
create index night_entries_night on public.night_entries (night_id, position);

-- Per-night overrides: close a table, or charge a different minimum spend tonight
create table public.night_tables (
  night_id   uuid not null references public.club_nights (id) on delete cascade,
  table_id   uuid not null references public.club_tables (id) on delete cascade,
  open       boolean not null default true,
  min_spend  int check (min_spend between 0 and 10000000),
  primary key (night_id, table_id)
);

-- ── Bookings ─────────────────────────────────────────────────
create table public.club_bookings (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  venue_id         uuid not null references public.venues (id) on delete cascade,
  night_id         uuid not null references public.club_nights (id) on delete cascade,
  kind             text not null check (kind in ('entry', 'table')),
  entry_id         uuid references public.night_entries (id) on delete restrict,
  table_id         uuid references public.club_tables (id) on delete restrict,
  qty              int not null default 1 check (qty between 1 and 10),
  guests           int not null check (guests between 1 and 60),
  amount           int not null default 0,     -- entries: price × qty; tables: minimum spend
  deposit          int not null default 0,     -- the part paid up front
  status           text not null default 'held' check (status in ('held', 'confirmed', 'cancelled', 'expired')),
  hold_expires_at  timestamptz,
  pay_mode         text not null default 'at_venue' check (pay_mode in ('at_venue', 'online')),
  payment_ref      text,
  pass_secret      text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  admitted         int not null default 0,
  admitted_at      timestamptz,
  note             text not null default '' check (char_length(note) <= 140),
  created_at       timestamptz not null default now(),
  confirmed_at     timestamptz,
  check ((kind = 'entry' and entry_id is not null and table_id is null) or (kind = 'table' and table_id is not null and entry_id is null)),
  check (admitted between 0 and guests)
);
create index club_bookings_user on public.club_bookings (user_id, created_at desc);
create index club_bookings_night on public.club_bookings (night_id, status);
create index club_bookings_held on public.club_bookings (hold_expires_at) where status = 'held';
-- One live booking per table per night: two people can never hold the same table
create unique index club_bookings_table_once on public.club_bookings (night_id, table_id)
  where kind = 'table' and status in ('held', 'confirmed');

alter table public.app_admins enable row level security;
alter table public.club_staff enable row level security;
alter table public.club_layouts enable row level security;
alter table public.club_tables enable row level security;
alter table public.club_nights enable row level security;
alter table public.night_entries enable row level security;
alter table public.night_tables enable row level security;
alter table public.club_bookings enable row level security;

-- Layout backgrounds and night posters: public pictures, written by club staff into <venue id>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-media', 'club-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ── Helpers ──────────────────────────────────────────────────
create or replace function private.is_app_admin(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins a where a.user_id = uid)
$$;

-- roles: which roles count ('door' staff can scan; owners/managers can also edit)
create or replace function private.club_role_ok(uid uuid, venue uuid, editing boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select private.is_app_admin(uid) or exists (
    select 1 from public.club_staff s
    where s.user_id = uid and s.venue_id = venue and (not editing or s.role in ('owner', 'manager'))
  )
$$;
grant execute on function private.club_role_ok(uuid, uuid, boolean) to authenticated;
grant execute on function private.is_app_admin(uuid) to authenticated;

create policy "club-media: staff write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'club-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and private.club_role_ok(auth.uid(), ((storage.foldername(name))[1])::uuid, true)
  );

-- Holds that ran out free their table / entries again
create or replace function private.sweep_holds()
returns void language sql security definer set search_path = public as $$
  update public.club_bookings set status = 'expired' where status = 'held' and hold_expires_at < now()
$$;

create or replace function private.live_booking(b public.club_bookings)
returns boolean language sql stable as $$
  select b.status = 'confirmed' or (b.status = 'held' and b.hold_expires_at > now())
$$;

create or replace function private.entries_taken(entry uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(b.qty), 0)::int from public.club_bookings b
  where b.entry_id = entry and (b.status = 'confirmed' or (b.status = 'held' and b.hold_expires_at > now()))
$$;

create or replace function private.night_json(n public.club_nights)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', n.id, 'venue_id', n.venue_id, 'title', n.title, 'lineup', n.lineup, 'notes', n.notes, 'image', n.image,
    'starts_at', n.starts_at, 'ends_at', n.ends_at, 'deposit_pct', n.deposit_pct, 'tables_open', n.tables_open, 'status', n.status,
    'from_price', (select min(e.price) from public.night_entries e where e.night_id = n.id),
    'entries_left', (select coalesce(sum(greatest(e.quota - private.entries_taken(e.id), 0)), 0) from public.night_entries e where e.night_id = n.id),
    'tables_left', case when n.tables_open then (
      select count(*) from public.club_tables t
      left join public.night_tables nt on nt.night_id = n.id and nt.table_id = t.id
      where t.venue_id = n.venue_id and t.active and coalesce(nt.open, true)
        and not exists (select 1 from public.club_bookings b where b.night_id = n.id and b.table_id = t.id and private.live_booking(b))
    ) else 0 end
  )
$$;

create or replace function private.club_booking_json(b public.club_bookings, with_secret boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id, 'kind', b.kind, 'status', case when b.status = 'held' and b.hold_expires_at < now() then 'expired' else b.status end,
    'qty', b.qty, 'guests', b.guests, 'amount', b.amount, 'deposit', b.deposit, 'pay_mode', b.pay_mode,
    'hold_expires_at', b.hold_expires_at, 'admitted', b.admitted, 'admitted_at', b.admitted_at, 'note', b.note,
    'created_at', b.created_at, 'confirmed_at', b.confirmed_at,
    'item', case b.kind
      when 'entry' then (select jsonb_build_object('id', e.id, 'kind', e.kind, 'label', e.label, 'people', e.people, 'price', e.price, 'redeemable', e.redeemable) from public.night_entries e where e.id = b.entry_id)
      else (select jsonb_build_object('id', t.id, 'kind', t.kind, 'label', t.label, 'zone', t.zone, 'seats_min', t.seats_min, 'seats_max', t.seats_max) from public.club_tables t where t.id = b.table_id)
    end,
    'night', (select private.night_json(n) from public.club_nights n where n.id = b.night_id),
    'venue', (select jsonb_build_object('id', v.id, 'name', v.name, 'area', coalesce(v.address, v.city, '')) from public.venues v where v.id = b.venue_id),
    'secret', case when with_secret then b.pass_secret end
  )
$$;

-- ── For guests ───────────────────────────────────────────────
-- A club's upcoming nights (next 30 days) and whether it takes bookings on Circle at all.
create or replace function public.club_home(venue uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v public.venues;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into v from public.venues where id = club_home.venue;
  if v.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'venue', jsonb_build_object('id', v.id, 'name', v.name, 'category', v.category, 'area', coalesce(v.address, v.city, '')),
    'is_staff', private.club_role_ok(me, v.id, false),
    'can_edit', private.club_role_ok(me, v.id, true),
    'has_layout', exists (select 1 from public.club_tables t where t.venue_id = v.id and t.active),
    'nights', coalesce((
      select jsonb_agg(private.night_json(n) order by n.starts_at)
      from public.club_nights n
      where n.venue_id = v.id and n.status = 'live' and n.ends_at > now() and n.starts_at < now() + interval '30 days'
    ), '[]'::jsonb)
  );
end $$;

-- Venues taking bookings on Circle (for Explore and the venue page)
create or replace function public.bookable_clubs()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct n.venue_id), '[]'::jsonb)
  from public.club_nights n
  where n.status = 'live' and n.ends_at > now() and n.starts_at < now() + interval '30 days'
$$;

-- One night: entry types with what's left, the floor map and every table's state tonight.
create or replace function public.club_night(night uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n public.club_nights;
  l public.club_layouts;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into n from public.club_nights where id = club_night.night;
  if n.id is null or (n.status <> 'live' and not private.club_role_ok(me, n.venue_id, false)) then raise exception 'not_found'; end if;
  select * into l from public.club_layouts where venue_id = n.venue_id;

  return jsonb_build_object(
    'night', private.night_json(n),
    'venue', (select jsonb_build_object('id', v.id, 'name', v.name, 'area', coalesce(v.address, v.city, '')) from public.venues v where v.id = n.venue_id),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'label', e.label, 'people', e.people, 'price', e.price, 'redeemable', e.redeemable,
        'valid_until', e.valid_until,
        'left', case when e.valid_until is not null and e.valid_until < now() then 0 else greatest(e.quota - private.entries_taken(e.id), 0) end
      ) order by e.position, e.price)
      from public.night_entries e where e.night_id = n.id
    ), '[]'::jsonb),
    'layout', case when l.venue_id is null then null else jsonb_build_object('width', l.width, 'height', l.height, 'background', l.background, 'shapes', l.shapes) end,
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'label', t.label, 'kind', t.kind, 'zone', t.zone, 'seats_min', t.seats_min, 'seats_max', t.seats_max,
        'min_spend', coalesce(nt.min_spend, t.min_spend), 'shape', t.shape, 'x', t.x, 'y', t.y, 'w', t.w, 'h', t.h, 'rotation', t.rotation,
        'state', case
          when not n.tables_open or not coalesce(nt.open, true) then 'closed'
          when exists (select 1 from public.club_bookings b where b.night_id = n.id and b.table_id = t.id and b.user_id = me and private.live_booking(b)) then 'yours'
          when exists (select 1 from public.club_bookings b where b.night_id = n.id and b.table_id = t.id and private.live_booking(b)) then 'taken'
          else 'open' end
      ) order by t.label)
      from public.club_tables t
      left join public.night_tables nt on nt.night_id = n.id and nt.table_id = t.id
      where t.venue_id = n.venue_id and t.active
    ), '[]'::jsonb)
  );
end $$;

-- Hold a table or entries for 10 minutes. kind 'entry': item = entry id, qty entries. kind 'table': item = table id.
create or replace function public.hold_club_booking(night uuid, kind text, item uuid, qty int default 1, guests int default null, note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n public.club_nights;
  e public.night_entries;
  t public.club_tables;
  nt public.night_tables;
  b public.club_bookings;
  amt int;
  ppl int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  perform private.sweep_holds();
  select * into n from public.club_nights where id = hold_club_booking.night;
  if n.id is null or n.status <> 'live' then raise exception 'not_found'; end if;
  if n.ends_at < now() then raise exception 'night_over'; end if;
  if (select count(*) from public.club_bookings x where x.user_id = me and x.status = 'held' and x.hold_expires_at > now()) >= 3 then
    raise exception 'too_many_holds';
  end if;
  if (select count(*) from public.club_bookings x where x.user_id = me and x.created_at > now() - interval '1 hour') >= 15 then
    raise exception 'rate_limited';
  end if;

  if hold_club_booking.kind = 'entry' then
    -- Lock the entry type so two people can't take the last one at once
    select * into e from public.night_entries x where x.id = hold_club_booking.item and x.night_id = n.id for update;
    if e.id is null then raise exception 'not_found'; end if;
    if e.valid_until is not null and e.valid_until < now() then raise exception 'entry_closed'; end if;
    if coalesce(hold_club_booking.qty, 0) not between 1 and 10 then raise exception 'invalid_qty'; end if;
    if private.entries_taken(e.id) + hold_club_booking.qty > e.quota then raise exception 'sold_out'; end if;
    amt := e.price * hold_club_booking.qty;
    ppl := e.people * hold_club_booking.qty;
    insert into public.club_bookings (user_id, venue_id, night_id, kind, entry_id, qty, guests, amount, deposit, hold_expires_at, note)
    values (me, n.venue_id, n.id, 'entry', e.id, hold_club_booking.qty, ppl, amt, amt, now() + interval '10 minutes', left(coalesce(hold_club_booking.note, ''), 140))
    returning * into b;
  elsif hold_club_booking.kind = 'table' then
    if not n.tables_open then raise exception 'tables_closed'; end if;
    select * into t from public.club_tables x where x.id = hold_club_booking.item and x.venue_id = n.venue_id and x.active;
    if t.id is null then raise exception 'not_found'; end if;
    select * into nt from public.night_tables x where x.night_id = n.id and x.table_id = t.id;
    if nt.night_id is not null and not nt.open then raise exception 'tables_closed'; end if;
    ppl := coalesce(hold_club_booking.guests, t.seats_min);
    if ppl not between t.seats_min and t.seats_max then raise exception 'invalid_guests'; end if;
    amt := coalesce(nt.min_spend, t.min_spend);
    begin
      insert into public.club_bookings (user_id, venue_id, night_id, kind, table_id, guests, amount, deposit, hold_expires_at, note)
      values (me, n.venue_id, n.id, 'table', t.id, ppl, amt, round(amt * n.deposit_pct / 100.0)::int, now() + interval '10 minutes', left(coalesce(hold_club_booking.note, ''), 140))
      returning * into b;
    exception when unique_violation then
      raise exception 'table_taken';
    end;
  else
    raise exception 'invalid_kind';
  end if;
  return private.club_booking_json(b, false);
end $$;

-- Confirm a hold. Pilot clubs: pay at the club. (Online payment will confirm from the payment webhook.)
create or replace function public.confirm_club_booking(booking uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b public.club_bookings;
  n public.club_nights;
  v public.venues;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into b from public.club_bookings x where x.id = confirm_club_booking.booking and x.user_id = me for update;
  if b.id is null then raise exception 'not_found'; end if;
  if b.status = 'confirmed' then return private.club_booking_json(b, true); end if;
  if b.status <> 'held' or b.hold_expires_at < now() then raise exception 'hold_expired'; end if;
  update public.club_bookings set status = 'confirmed', confirmed_at = now(), hold_expires_at = null where id = b.id returning * into b;

  -- It shows in "Your plans" with the rest
  select * into n from public.club_nights where id = b.night_id;
  select * into v from public.venues where id = b.venue_id;
  insert into public.plans (user_id, kind, ref_id, title, subtitle, image, starts_at, guests, package_name, total, status, details)
  values (me, 'club', b.id::text, left(v.name, 120),
    coalesce(nullif(n.title, ''), 'Club night'), coalesce(n.image, ''), n.starts_at, least(b.guests, 100),
    left(coalesce((select e.label from public.night_entries e where e.id = b.entry_id), 'Table ' || (select t.label from public.club_tables t where t.id = b.table_id)), 60),
    b.amount, 'confirmed', jsonb_build_object('club_booking', b.id));
  return private.club_booking_json(b, true);
end $$;

create or replace function public.cancel_club_booking(booking uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b public.club_bookings;
  n public.club_nights;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into b from public.club_bookings x where x.id = cancel_club_booking.booking and x.user_id = me for update;
  if b.id is null then raise exception 'not_found'; end if;
  if b.status not in ('held', 'confirmed') then return false; end if;
  select * into n from public.club_nights where id = b.night_id;
  if b.status = 'confirmed' and (b.admitted > 0 or n.starts_at < now()) then raise exception 'too_late'; end if;
  update public.club_bookings set status = 'cancelled' where id = b.id;
  update public.plans set status = 'cancelled' where user_id = me and kind = 'club' and ref_id = b.id::text;
  return true;
end $$;

create or replace function public.my_club_bookings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.club_booking_json(b, false) order by n.starts_at desc), '[]'::jsonb)
  from public.club_bookings b join public.club_nights n on n.id = b.night_id
  where b.user_id = auth.uid() and b.status in ('confirmed', 'cancelled')
$$;

-- Your pass, with the secret the app turns into a QR that changes every 30 seconds
create or replace function public.club_pass(booking uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select private.club_booking_json(b, b.status = 'confirmed')
  from public.club_bookings b where b.id = club_pass.booking and b.user_id = auth.uid()
$$;

-- ── At the door ──────────────────────────────────────────────
-- The QR says circle:pass:<booking id>:<code>, code = first 10 hex of sha256(secret:<30 s window>).
-- The current window and the one either side are accepted (phone clocks drift).
create or replace function private.pass_code(secret text, slot bigint)
returns text language sql immutable set search_path = public, extensions as $$
  select left(encode(extensions.digest(secret || ':' || slot::text, 'sha256'), 'hex'), 10)
$$;

create or replace function public.club_door_scan(payload text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  parts text[] := string_to_array(trim(coalesce(payload, '')), ':');
  b public.club_bookings;
  slot bigint := floor(extract(epoch from now()) / 30);
  p public.profiles;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if array_length(parts, 1) <> 4 or parts[1] <> 'circle' or parts[2] <> 'pass' or parts[3] !~ '^[0-9a-f-]{36}$' then
    raise exception 'not_a_pass';
  end if;
  select * into b from public.club_bookings where id = parts[3]::uuid;
  if b.id is null then raise exception 'not_a_pass'; end if;
  if not private.club_role_ok(me, b.venue_id, false) then raise exception 'not_your_club'; end if;
  if parts[4] not in (private.pass_code(b.pass_secret, slot), private.pass_code(b.pass_secret, slot - 1), private.pass_code(b.pass_secret, slot + 1)) then
    raise exception 'pass_expired';   -- a screenshot, or the guest's clock is way off
  end if;
  select * into p from public.profiles where id = b.user_id;
  return private.club_booking_json(b, false) || jsonb_build_object(
    'guest', jsonb_build_object('name', coalesce(p.full_name, p.first_name), 'photo', private.first_photo(p.id), 'age', private.age_of(p.dob))
  );
end $$;

-- Let people in: count = how many of the group walked in now. The booker is now "here" at the club.
create or replace function public.club_admit(booking uuid, count int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  b public.club_bookings;
  n public.club_nights;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into b from public.club_bookings where id = club_admit.booking for update;
  if b.id is null then raise exception 'not_found'; end if;
  if not private.club_role_ok(me, b.venue_id, false) then raise exception 'not_your_club'; end if;
  if b.status <> 'confirmed' then raise exception 'not_confirmed'; end if;
  select * into n from public.club_nights where id = b.night_id;
  if now() < n.starts_at - interval '2 hours' or now() > n.ends_at + interval '2 hours' then raise exception 'wrong_night'; end if;
  if club_admit.count < 1 or b.admitted + club_admit.count > b.guests then raise exception 'too_many'; end if;
  update public.club_bookings set admitted = admitted + club_admit.count, admitted_at = coalesce(admitted_at, now())
  where id = b.id returning * into b;
  perform private.set_presence(b.user_id, b.venue_id, 'door');
  return private.club_booking_json(b, false);
end $$;

-- ── For club staff ───────────────────────────────────────────
create or replace function public.club_admin_venues()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id, 'name', v.name, 'area', coalesce(v.address, v.city, ''), 'category', v.category,
      'role', case when private.is_app_admin(auth.uid()) then 'admin' else s.role end,
      'has_layout', exists (select 1 from public.club_tables t where t.venue_id = v.id and t.active),
      'upcoming', (select count(*) from public.club_nights n where n.venue_id = v.id and n.ends_at > now() and n.status <> 'cancelled')
    ) order by v.name), '[]'::jsonb)
  from public.venues v
  left join public.club_staff s on s.venue_id = v.id and s.user_id = auth.uid()
  where (s.user_id is not null) or (private.is_app_admin(auth.uid()) and v.category in ('club', 'lounge', 'bar'))
$$;

create or replace function public.club_admin_home(venue uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l public.club_layouts;
begin
  if not private.club_role_ok(me, club_admin_home.venue, false) then raise exception 'not_your_club'; end if;
  select * into l from public.club_layouts where venue_id = club_admin_home.venue;
  return jsonb_build_object(
    'venue', (select jsonb_build_object('id', v.id, 'name', v.name, 'area', coalesce(v.address, v.city, ''), 'category', v.category) from public.venues v where v.id = club_admin_home.venue),
    'can_edit', private.club_role_ok(me, club_admin_home.venue, true),
    'is_admin', private.is_app_admin(me),
    'layout', case when l.venue_id is null then null else jsonb_build_object('width', l.width, 'height', l.height, 'background', l.background, 'shapes', l.shapes, 'updated_at', l.updated_at) end,
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'label', t.label, 'kind', t.kind, 'zone', t.zone, 'seats_min', t.seats_min, 'seats_max', t.seats_max,
        'min_spend', t.min_spend, 'shape', t.shape, 'x', t.x, 'y', t.y, 'w', t.w, 'h', t.h, 'rotation', t.rotation
      ) order by t.label)
      from public.club_tables t where t.venue_id = club_admin_home.venue and t.active
    ), '[]'::jsonb),
    'nights', coalesce((
      select jsonb_agg(private.night_json(n) || jsonb_build_object(
        'entries', coalesce((select jsonb_agg(jsonb_build_object(
          'id', e.id, 'kind', e.kind, 'label', e.label, 'people', e.people, 'price', e.price, 'redeemable', e.redeemable,
          'quota', e.quota, 'valid_until', e.valid_until, 'sold', private.entries_taken(e.id)) order by e.position)
          from public.night_entries e where e.night_id = n.id), '[]'::jsonb),
        'booked', (select count(*) from public.club_bookings b where b.night_id = n.id and b.status = 'confirmed'),
        'guests', (select coalesce(sum(b.guests), 0) from public.club_bookings b where b.night_id = n.id and b.status = 'confirmed'),
        'admitted', (select coalesce(sum(b.admitted), 0) from public.club_bookings b where b.night_id = n.id and b.status = 'confirmed')
      ) order by n.starts_at)
      from public.club_nights n
      where n.venue_id = club_admin_home.venue and n.ends_at > now() - interval '2 days'
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', p.first_name, 'username', p.username, 'role', s.role) order by s.role, p.first_name)
      from public.club_staff s join public.profiles p on p.id = s.user_id where s.venue_id = club_admin_home.venue
    ), '[]'::jsonb)
  );
end $$;

-- Save the floor: layout + tables. Tables keep their ids; ones removed with bookings are retired, not deleted.
-- payload: {width, height, background, shapes: [...], tables: [{id?, label, kind, zone, seats_min, seats_max, min_spend, shape, x, y, w, h, rotation}]}
create or replace function public.club_save_layout(venue uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  t jsonb;
  keep uuid[] := '{}';
  tid uuid;
begin
  if not private.club_role_ok(me, club_save_layout.venue, true) then raise exception 'not_your_club'; end if;
  if jsonb_typeof(payload->'tables') <> 'array' or jsonb_array_length(payload->'tables') > 200 then raise exception 'invalid_layout'; end if;
  if jsonb_array_length(coalesce(payload->'shapes', '[]')) > 200 then raise exception 'invalid_layout'; end if;

  insert into public.club_layouts (venue_id, width, height, background, shapes, updated_by, updated_at)
  values (club_save_layout.venue, coalesce((payload->>'width')::int, 1000), coalesce((payload->>'height')::int, 700),
    nullif(payload->>'background', ''), coalesce(payload->'shapes', '[]'), me, now())
  on conflict (venue_id) do update set width = excluded.width, height = excluded.height, background = excluded.background,
    shapes = excluded.shapes, updated_by = me, updated_at = now();

  -- Labels are unique among active tables, so retire everything first and bring back what's kept
  for t in select * from jsonb_array_elements(payload->'tables') loop
    tid := nullif(t->>'id', '')::uuid;
    if tid is not null and not exists (select 1 from public.club_tables x where x.id = tid and x.venue_id = club_save_layout.venue) then
      tid := null;
    end if;
    if tid is not null then keep := keep || tid; end if;
  end loop;
  update public.club_tables set active = false where venue_id = club_save_layout.venue and active;

  for t in select * from jsonb_array_elements(payload->'tables') loop
    tid := nullif(t->>'id', '')::uuid;
    if tid is not null and tid = any(keep) then
      update public.club_tables set
        label = left(t->>'label', 12), kind = coalesce(t->>'kind', 'table'), zone = left(coalesce(t->>'zone', ''), 30),
        seats_min = (t->>'seats_min')::int, seats_max = (t->>'seats_max')::int, min_spend = coalesce((t->>'min_spend')::int, 0),
        shape = coalesce(t->>'shape', 'rect'), x = (t->>'x')::real, y = (t->>'y')::real, w = (t->>'w')::real, h = (t->>'h')::real,
        rotation = coalesce((t->>'rotation')::real, 0), active = true
      where id = tid;
    else
      insert into public.club_tables (venue_id, label, kind, zone, seats_min, seats_max, min_spend, shape, x, y, w, h, rotation)
      values (club_save_layout.venue, left(t->>'label', 12), coalesce(t->>'kind', 'table'), left(coalesce(t->>'zone', ''), 30),
        (t->>'seats_min')::int, (t->>'seats_max')::int, coalesce((t->>'min_spend')::int, 0), coalesce(t->>'shape', 'rect'),
        (t->>'x')::real, (t->>'y')::real, (t->>'w')::real, (t->>'h')::real, coalesce((t->>'rotation')::real, 0));
    end if;
  end loop;

  -- Retired tables nobody ever booked can go for good
  delete from public.club_tables x where x.venue_id = club_save_layout.venue and not x.active
    and not exists (select 1 from public.club_bookings b where b.table_id = x.id);
  return public.club_admin_home(club_save_layout.venue);
exception when unique_violation then
  raise exception 'duplicate_label';
end $$;

-- Create or edit a night with its entry types.
-- payload: {id?, title, lineup, notes, image, starts_at, ends_at, deposit_pct, tables_open, status,
--           entries: [{id?, kind, label, people, price, redeemable, quota, valid_until}]}
create or replace function public.club_save_night(venue uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  nid uuid := nullif(payload->>'id', '')::uuid;
  e jsonb;
  eid uuid;
  keep uuid[] := '{}';
  pos int := 0;
begin
  if not private.club_role_ok(me, club_save_night.venue, true) then raise exception 'not_your_club'; end if;
  if jsonb_array_length(coalesce(payload->'entries', '[]')) > 12 then raise exception 'too_many_entries'; end if;

  if nid is not null and exists (select 1 from public.club_nights n where n.id = nid and n.venue_id = club_save_night.venue) then
    update public.club_nights set
      title = left(coalesce(payload->>'title', ''), 80), lineup = left(coalesce(payload->>'lineup', ''), 200),
      notes = left(coalesce(payload->>'notes', ''), 500), image = nullif(payload->>'image', ''),
      starts_at = (payload->>'starts_at')::timestamptz, ends_at = (payload->>'ends_at')::timestamptz,
      deposit_pct = coalesce((payload->>'deposit_pct')::int, 0), tables_open = coalesce((payload->>'tables_open')::boolean, true),
      status = coalesce(payload->>'status', 'live')
    where id = nid;
  else
    insert into public.club_nights (venue_id, title, lineup, notes, image, starts_at, ends_at, deposit_pct, tables_open, status, created_by)
    values (club_save_night.venue, left(coalesce(payload->>'title', ''), 80), left(coalesce(payload->>'lineup', ''), 200),
      left(coalesce(payload->>'notes', ''), 500), nullif(payload->>'image', ''),
      (payload->>'starts_at')::timestamptz, (payload->>'ends_at')::timestamptz,
      coalesce((payload->>'deposit_pct')::int, 0), coalesce((payload->>'tables_open')::boolean, true), coalesce(payload->>'status', 'live'), me)
    returning id into nid;
  end if;

  for e in select * from jsonb_array_elements(coalesce(payload->'entries', '[]')) loop
    eid := nullif(e->>'id', '')::uuid;
    if eid is not null and exists (select 1 from public.night_entries x where x.id = eid and x.night_id = nid) then
      update public.night_entries set kind = e->>'kind', label = left(e->>'label', 40), people = (e->>'people')::int,
        price = (e->>'price')::int, redeemable = coalesce((e->>'redeemable')::boolean, false),
        quota = greatest((e->>'quota')::int, private.entries_taken(eid)), valid_until = nullif(e->>'valid_until', '')::timestamptz, position = pos
      where id = eid;
    else
      insert into public.night_entries (night_id, kind, label, people, price, redeemable, quota, valid_until, position)
      values (nid, e->>'kind', left(e->>'label', 40), (e->>'people')::int, (e->>'price')::int, coalesce((e->>'redeemable')::boolean, false),
        (e->>'quota')::int, nullif(e->>'valid_until', '')::timestamptz, pos)
      returning id into eid;
    end if;
    keep := keep || eid;
    pos := pos + 1;
  end loop;
  -- Entry types taken out: gone if never sold, else set to sold out
  delete from public.night_entries x where x.night_id = nid and not (x.id = any(keep))
    and not exists (select 1 from public.club_bookings b where b.entry_id = x.id);
  update public.night_entries x set quota = private.entries_taken(x.id) where x.night_id = nid and not (x.id = any(keep));
  return public.club_admin_home(club_save_night.venue);
end $$;

-- Everyone booked for a night, for the door list
create or replace function public.club_night_bookings(night uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  n public.club_nights;
begin
  select * into n from public.club_nights where id = club_night_bookings.night;
  if n.id is null or not private.club_role_ok(auth.uid(), n.venue_id, false) then raise exception 'not_your_club'; end if;
  return coalesce((
    select jsonb_agg(private.club_booking_json(b, false) || jsonb_build_object(
      'guest', jsonb_build_object('name', coalesce(p.full_name, p.first_name), 'photo', private.first_photo(p.id))
    ) order by b.kind desc, b.confirmed_at)
    from public.club_bookings b join public.profiles p on p.id = b.user_id
    where b.night_id = n.id and b.status = 'confirmed'
  ), '[]'::jsonb);
end $$;

-- Circle admins add club staff by username
create or replace function public.club_set_staff(venue uuid, username text, role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  uid uuid;
begin
  if not (private.is_app_admin(me) or exists (select 1 from public.club_staff s where s.venue_id = club_set_staff.venue and s.user_id = me and s.role = 'owner')) then
    raise exception 'not_allowed';
  end if;
  select id into uid from public.profiles where lower(profiles.username) = lower(trim(leading '@' from club_set_staff.username));
  if uid is null then raise exception 'user_not_found'; end if;
  if club_set_staff.role = 'remove' then
    delete from public.club_staff s where s.venue_id = club_set_staff.venue and s.user_id = uid;
  else
    if club_set_staff.role not in ('owner', 'manager', 'door') then raise exception 'invalid_role'; end if;
    insert into public.club_staff (venue_id, user_id, role) values (club_set_staff.venue, uid, club_set_staff.role)
    on conflict (venue_id, user_id) do update set role = excluded.role;
  end if;
  return public.club_admin_home(club_set_staff.venue);
end $$;

-- ── Grants ───────────────────────────────────────────────────
revoke all on function
  public.club_home(uuid), public.bookable_clubs(), public.club_night(uuid),
  public.hold_club_booking(uuid, text, uuid, int, int, text), public.confirm_club_booking(uuid), public.cancel_club_booking(uuid),
  public.my_club_bookings(), public.club_pass(uuid), public.club_door_scan(text), public.club_admit(uuid, int),
  public.club_admin_venues(), public.club_admin_home(uuid), public.club_save_layout(uuid, jsonb), public.club_save_night(uuid, jsonb),
  public.club_night_bookings(uuid), public.club_set_staff(uuid, text, text)
from public, anon;
grant execute on function
  public.club_home(uuid), public.bookable_clubs(), public.club_night(uuid),
  public.hold_club_booking(uuid, text, uuid, int, int, text), public.confirm_club_booking(uuid), public.cancel_club_booking(uuid),
  public.my_club_bookings(), public.club_pass(uuid), public.club_door_scan(text), public.club_admit(uuid, int),
  public.club_admin_venues(), public.club_admin_home(uuid), public.club_save_layout(uuid, jsonb), public.club_save_night(uuid, jsonb),
  public.club_night_bookings(uuid), public.club_set_staff(uuid, text, text)
to authenticated;

-- Circle admins are added straight in the database (insert into public.app_admins), never in a migration.
