-- Circle server logic.
-- Everything that returns another user's data goes through these SECURITY DEFINER functions,
-- so privacy rules (claude.md §2, §13) are enforced in one place, not in the client.

-- ─────────────────────────────────────────────────────────────
-- Private helpers (schema `private` is not exposed through the API)
-- ─────────────────────────────────────────────────────────────

create or replace function private.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- New auth user → empty profile
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- 18+ gate (§2.5). A CHECK can't use current_date, so this is a trigger.
create or replace function private.enforce_adult()
returns trigger language plpgsql as $$
begin
  if new.dob is not null and new.dob > (current_date - interval '18 years')::date then
    raise exception 'under_18' using errcode = 'P0001', hint = 'Circle is for people 18 and over.';
  end if;
  return new;
end $$;

create trigger profiles_adult before insert or update of dob on public.profiles
  for each row execute function private.enforce_adult();

create or replace function private.age_of(d date)
returns int language sql stable as $$
  select case when d is null then null else date_part('year', age(current_date, d))::int end
$$;

create or replace function private.is_connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.connections
    where user_a = least(a, b) and user_b = greatest(a, b)
  )
$$;

create or replace function private.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;

create or replace function private.is_conversation_member(conv uuid, uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversations c
    join public.connections k on k.id = c.connection_id
    where c.id = conv and (k.user_a = uid or k.user_b = uid)
  )
$$;

-- Does someone with preferences `pref` want to meet someone of `g`?
create or replace function private.wants(pref text[], g text)
returns boolean language sql immutable as $$
  select g is not null and (
    'everyone' = any (pref)
    or (g = 'woman' and 'women' = any (pref))
    or (g = 'man' and 'men' = any (pref))
  )
$$;

-- Distance → band. Raw distances never leave the database.
create or replace function private.distance_band(meters double precision)
returns text language sql immutable as $$
  select case
    when meters < 1000 then '< 1 km'
    when meters < 3000 then '1–3 km'
    when meters < 5000 then '3–5 km'
    else '5+ km'
  end
$$;

-- Round to 250 m then add ±400 m of jitter that is stable per pair for an hour,
-- so moving around and re-querying can't triangulate someone.
create or replace function private.jittered(meters double precision, a uuid, b uuid)
returns double precision language sql stable as $$
  select greatest(
    0,
    round(meters / 250.0) * 250.0
      + (abs(hashtext(least(a, b)::text || greatest(a, b)::text || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'))) % 801) - 400
  )
$$;

-- Answer accessors (by question key)
create or replace function private.answer(uid uuid, qkey text)
returns jsonb language sql stable security definer set search_path = public as $$
  select a.answer
  from public.user_answers a
  join public.onboarding_questions q on q.id = a.question_id
  where a.user_id = uid and q.key = qkey
$$;

create or replace function private.answer_array(uid uuid, qkey text)
returns text[] language sql stable as $$
  select coalesce(
    (select array_agg(v) from jsonb_array_elements_text(
      case when jsonb_typeof(private.answer(uid, qkey)) = 'array' then private.answer(uid, qkey) else '[]'::jsonb end
    ) v),
    '{}'
  )
$$;

create or replace function private.jaccard(a text[], b text[])
returns numeric language sql immutable as $$
  select case
    when coalesce(cardinality(a), 0) = 0 or coalesce(cardinality(b), 0) = 0 then 0
    else (select count(*) from (select unnest(a) intersect select unnest(b)) i)::numeric
       / (select count(*) from (select unnest(a) union select unnest(b)) u)::numeric
  end
$$;

-- Ordinal similarity on a list of ordered values (1 = identical, 0 = opposite ends)
create or replace function private.ordinal_sim(a text, b text, scale text[])
returns numeric language sql immutable as $$
  select case
    when a is null or b is null then 0.5
    when array_position(scale, a) is null or array_position(scale, b) is null then 0.5
    else 1 - abs(array_position(scale, a) - array_position(scale, b))::numeric / (cardinality(scale) - 1)
  end
$$;

-- Top verified badges for display
create or replace function private.badges_json(uid uuid, max_count int)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(b order by b->>'verified_at' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', bd.id, 'name', bd.name, 'subtitle', bd.subtitle, 'type', bd.type,
      'tier', bd.tier, 'icon_key', bd.icon_key, 'status', ub.status, 'verified_at', ub.verified_at
    ) b
    from public.user_badges ub
    join public.badges bd on bd.id = ub.badge_id
    where ub.user_id = uid and ub.status = 'verified'
    order by ub.verified_at desc
    limit max_count
  ) s
$$;

-- ─────────────────────────────────────────────────────────────
-- Compatibility (§8). Weights come from compatibility_weights.
-- ─────────────────────────────────────────────────────────────
create or replace function private.compatibility(a uuid, b uuid)
returns int language plpgsql stable security definer set search_path = public as $$
declare
  w_scenes numeric; w_music numeric; w_pace numeric; w_intent numeric; w_habits numeric; w_badges numeric;
  s_scenes numeric; s_music numeric; s_pace numeric; s_intent numeric; s_habits numeric; s_badges numeric;
  pace_a numeric; pace_b numeric; intent_a text; intent_b text;
  shared int; total numeric;
begin
  select
    coalesce(max(weight) filter (where key = 'scenes'), 0.30),
    coalesce(max(weight) filter (where key = 'music'), 0.20),
    coalesce(max(weight) filter (where key = 'pace'), 0.15),
    coalesce(max(weight) filter (where key = 'intent'), 0.15),
    coalesce(max(weight) filter (where key = 'habits'), 0.10),
    coalesce(max(weight) filter (where key = 'badges'), 0.10)
  into w_scenes, w_music, w_pace, w_intent, w_habits, w_badges
  from public.compatibility_weights;

  s_scenes := private.jaccard(private.answer_array(a, 'scenes'), private.answer_array(b, 'scenes'));
  s_music  := private.jaccard(private.answer_array(a, 'music'),  private.answer_array(b, 'music'));

  pace_a := (private.answer(a, 'pace'))::text::numeric;
  pace_b := (private.answer(b, 'pace'))::text::numeric;
  s_pace := case when pace_a is null or pace_b is null then 0.5 else 1 - abs(pace_a - pace_b) / 4 end;

  intent_a := private.answer(a, 'intent') #>> '{}';
  intent_b := private.answer(b, 'intent') #>> '{}';
  s_intent := case
    when intent_a is null or intent_b is null then 0.5
    when intent_a = intent_b then 1
    when 'open' in (intent_a, intent_b) then 0.6
    else 0.2
  end;

  s_habits := (
    private.ordinal_sim(private.answer(a, 'drinking') #>> '{}', private.answer(b, 'drinking') #>> '{}',
                        array['never', 'rarely', 'socially', 'often'])
    + private.ordinal_sim(private.answer(a, 'smoking') #>> '{}', private.answer(b, 'smoking') #>> '{}',
                        array['never', 'socially', 'regularly'])
  ) / 2;

  select count(*) into shared
  from public.user_badges x
  join public.user_badges y on y.badge_id = x.badge_id
  where x.user_id = a and y.user_id = b and x.status = 'verified' and y.status = 'verified';
  s_badges := least(1, shared / 3.0);

  total := w_scenes + w_music + w_pace + w_intent + w_habits + w_badges;
  if total = 0 then return 0; end if;

  return round(100 * (
    w_scenes * s_scenes + w_music * s_music + w_pace * s_pace
    + w_intent * s_intent + w_habits * s_habits + w_badges * s_badges
  ) / total);
end $$;

-- What the viewer is allowed to know about a request between them and `other`.
-- Declines are silent (§9): the sender keeps seeing "pending" until it would have expired.
create or replace function private.request_state(viewer uuid, other uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case
       when r.status in ('pending', 'declined') and r.created_at > now() - interval '7 days' then 'sent'
       else null
     end
     from public.requests r where r.from_user = viewer and r.to_user = other),
    (select 'received'
     from public.requests r
     where r.from_user = other and r.to_user = viewer
       and r.status = 'pending' and r.created_at > now() - interval '7 days')
  )
$$;

create or replace function private.present_venue(uid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select venue_id from public.venue_presence
  where user_id = uid and status = 'here'
    and last_seen_at > now() - interval '15 minutes' and expires_at > now()
  limit 1
$$;

create or replace function private.inside_venue(v public.venues, g extensions.geography)
returns boolean language sql stable set search_path = public, extensions as $$
  select case
    when v.geofence is not null then st_covers(v.geofence, g)
    else st_dwithin(v.geog, g, v.radius_m)
  end
$$;

-- ─────────────────────────────────────────────────────────────
-- Public RPCs
-- ─────────────────────────────────────────────────────────────

-- ── Onboarding ──
create or replace function public.save_answer(question_key text, value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  q public.onboarding_questions;
  field text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into q from public.onboarding_questions where key = question_key and active;
  if q.id is null then raise exception 'unknown_question'; end if;

  -- Shape validation
  if q.type in ('text', 'date', 'single') and jsonb_typeof(value) <> 'string' then
    raise exception 'invalid_answer';
  elsif q.type = 'multi' and (jsonb_typeof(value) <> 'array' or jsonb_array_length(value) = 0) then
    raise exception 'invalid_answer';
  elsif q.type = 'slider' and jsonb_typeof(value) <> 'number' then
    raise exception 'invalid_answer';
  end if;

  -- Text answers are required unless the question is marked optional (e.g. Instagram)
  if q.type = 'text' and char_length(trim(value #>> '{}')) = 0
     and coalesce((q.meta->>'optional')::boolean, false) = false then
    raise exception 'invalid_answer';
  end if;

  -- Instagram: plain username, normalised ("@Name" → "name"). Empty means "skipped".
  if q.meta->>'profile_field' = 'instagram_handle' then
    value := to_jsonb(lower(regexp_replace(trim(value #>> '{}'), '^@', '')));
    if value #>> '{}' <> '' and value #>> '{}' !~ '^[a-z0-9._]{1,30}$' then
      raise exception 'invalid_handle';
    end if;
  end if;

  if q.type = 'single' and not exists (
    select 1 from jsonb_array_elements(q.options) o where o->>'value' = value #>> '{}'
  ) then
    raise exception 'invalid_answer';
  end if;

  if q.type = 'multi' and exists (
    select 1 from jsonb_array_elements_text(value) v
    where not exists (select 1 from jsonb_array_elements(q.options) o where o->>'value' = v)
  ) then
    raise exception 'invalid_answer';
  end if;

  if q.type = 'slider' and (
    (value)::text::numeric < coalesce((q.meta->>'min')::numeric, 1)
    or (value)::text::numeric > coalesce((q.meta->>'max')::numeric, 5)
  ) then
    raise exception 'invalid_answer';
  end if;

  -- Mirror into profile columns where the question maps to one
  field := q.meta->>'profile_field';
  if field = 'first_name' then
    update public.profiles set first_name = trim(value #>> '{}') where id = me;
  elsif field = 'full_name' then
    update public.profiles set full_name = trim(value #>> '{}') where id = me;
  elsif field = 'city' then
    update public.profiles set city = trim(value #>> '{}') where id = me;
  elsif field = 'dob' then
    update public.profiles set dob = (value #>> '{}')::date where id = me;  -- 18+ trigger fires here
  elsif field = 'gender' then
    update public.profiles set gender = value #>> '{}' where id = me;
  elsif field = 'interested_in' then
    update public.profiles set interested_in = array(select jsonb_array_elements_text(value)) where id = me;
  elsif field = 'instagram_handle' then
    update public.profiles set instagram_handle = nullif(value #>> '{}', '') where id = me;
  end if;

  insert into public.user_answers (user_id, question_id, answer, updated_at)
  values (me, q.id, value, now())
  on conflict (user_id, question_id) do update set answer = excluded.answer, updated_at = now();
end $$;

create or replace function public.complete_onboarding()
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p public.profiles;
  missing int;
  photo_count int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into p from public.profiles where id = me;

  select count(*) into missing
  from public.onboarding_questions q
  where q.active and q.type <> 'photos'
    and not exists (select 1 from public.user_answers a where a.user_id = me and a.question_id = q.id);
  if missing > 0 then raise exception 'onboarding_incomplete'; end if;

  select count(*) into photo_count from public.profile_photos where user_id = me;
  if photo_count < 2 then raise exception 'photos_required'; end if;

  if p.dob is null or private.age_of(p.dob) < 18 then raise exception 'under_18'; end if;

  update public.profiles set onboarding_completed = true where id = me;
end $$;

-- ── Location & venue check-in (§7) ──
create or replace function public.update_location(lat double precision, lng double precision, accuracy real, mocked boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  pt extensions.geography := st_setsrid(st_makepoint(lng, lat), 4326)::extensions.geography;
  v public.venues;
  presence_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if lat not between -90 and 90 or lng not between -180 and 180 then raise exception 'invalid_location'; end if;

  insert into public.user_locations (user_id, geog, accuracy_m, is_mocked, updated_at)
  values (me, pt, accuracy, coalesce(mocked, false), now())
  on conflict (user_id) do update
    set geog = excluded.geog, accuracy_m = excluded.accuracy_m, is_mocked = excluded.is_mocked, updated_at = now();

  insert into public.location_pings (user_id, geog, accuracy_m, is_mocked)
  values (me, pt, accuracy, coalesce(mocked, false));

  -- End presences that have gone stale (left the geofence > 15 min, or 3 h cap)
  update public.venue_presence
  set status = 'left'
  where user_id = me and status = 'here'
    and (last_seen_at < now() - interval '15 minutes' or expires_at < now());

  -- Check-ins need a real, accurate fix
  if coalesce(mocked, false) or accuracy is null or accuracy > 50 then
    return;
  end if;

  select * into v from public.venues vv
  where st_dwithin(vv.geog, pt, 300) and private.inside_venue(vv, pt)
  order by st_distance(vv.geog, pt)
  limit 1;

  if v.id is null then return; end if;

  update public.venue_presence
  set last_seen_at = now(), expires_at = now() + interval '3 hours'
  where user_id = me and venue_id = v.id and status = 'here'
  returning id into presence_id;

  if presence_id is not null then return; end if;

  -- Dwell ≥ 10 min: an earlier accurate, real ping inside this venue 10–40 min ago
  if exists (
    select 1 from public.location_pings lp
    where lp.user_id = me and not lp.is_mocked and lp.accuracy_m <= 50
      and lp.recorded_at between now() - interval '40 minutes' and now() - interval '10 minutes'
      and private.inside_venue(v, lp.geog)
  ) then
    update public.venue_presence set status = 'left' where user_id = me and status = 'here';
    insert into public.venue_presence (user_id, venue_id) values (me, v.id);
  end if;
end $$;

-- ── Discovery (§7.3) ──
create or replace function public.nearby_people(radius_m int default 5000)
returns table (
  user_id uuid,
  initial text,
  age int,
  badges jsonb,
  compatibility int,
  distance_band text,
  active_now boolean,
  request_state text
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
    private.request_state(me, s.id)
  from scored s
  order by s.score desc, s.dist asc, s.badge_count desc;
end $$;

-- ── Venue mode (§7.4) ──
create or replace function public.current_venue()
returns table (venue_id uuid, name text, category text, people_here int)
language sql stable security definer set search_path = public as $$
  select v.id, v.name, v.category,
    (select count(*)::int
     from public.venue_presence vp
     join public.profiles p on p.id = vp.user_id
     where vp.venue_id = v.id and vp.status = 'here'
       and vp.last_seen_at > now() - interval '15 minutes' and vp.expires_at > now()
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
    and vp.last_seen_at > now() - interval '15 minutes' and vp.expires_at > now()
    and vp.user_id <> me
    and p.show_at_venues and not p.ghost_mode and p.onboarding_completed
    and not private.is_blocked(me, p.id)
  order by 5 desc;
end $$;

-- ── The one serializer for another user's profile (§13) ──
create or replace function public.get_user_view(target uuid)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  p public.profiles;
  full_view boolean;
  same_venue boolean;
  my_loc extensions.geography;
  their_loc extensions.geography;
  their_updated timestamptz;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into p from public.profiles where id = target;
  if p.id is null or private.is_blocked(me, target) or (target <> me and not p.onboarding_completed) then
    raise exception 'not_found';
  end if;

  full_view := target = me or private.is_connected(me, target);

  if full_view then
    return jsonb_build_object(
      'view', 'full',
      'id', p.id,
      'first_name', p.first_name,
      'full_name', p.full_name,
      'age', private.age_of(p.dob),
      'city', p.city,
      'bio', p.bio,
      'instagram_handle', p.instagram_handle,
      'photos', coalesce((
        select jsonb_agg(ph.storage_path order by ph.position)
        from public.profile_photos ph
        where ph.user_id = p.id and (ph.moderation_status = 'approved' or target = me)
      ), '[]'::jsonb),
      'badges', case when target = me
        then coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', bd.id, 'name', bd.name, 'subtitle', bd.subtitle, 'type', bd.type,
            'tier', bd.tier, 'icon_key', bd.icon_key, 'status', ub.status, 'verified_at', ub.verified_at
          ) order by ub.created_at desc)
          from public.user_badges ub join public.badges bd on bd.id = ub.badge_id
          where ub.user_id = me and ub.status <> 'rejected'), '[]'::jsonb)
        else private.badges_json(p.id, 50)
      end,
      'is_self', target = me,
      'connected', target <> me
    );
  end if;

  -- Limited view: never photos, full name, Instagram, or location
  same_venue := private.present_venue(me) is not null and private.present_venue(me) = private.present_venue(target);
  select geog into my_loc from public.user_locations where user_id = me;
  select geog, updated_at into their_loc, their_updated from public.user_locations where user_id = target;

  return jsonb_build_object(
    'view', 'limited',
    'id', p.id,
    'display_name', case when same_venue then p.first_name else upper(left(p.first_name, 1)) end,
    'is_initial', not same_venue,
    'age', private.age_of(p.dob),
    'badges', private.badges_json(p.id, 50),
    'compatibility', private.compatibility(me, target),
    'distance_band', case
      when my_loc is not null and their_loc is not null and their_updated > now() - interval '30 minutes' and not p.ghost_mode
      then private.distance_band(private.jittered(st_distance(my_loc, their_loc), me, target))
    end,
    'request_state', private.request_state(me, target),
    'incoming_request_id', (
      select r.id from public.requests r
      where r.from_user = target and r.to_user = me and r.status = 'pending'
        and r.created_at > now() - interval '7 days'
    ),
    'at_same_venue', same_venue
  );
end $$;

-- ── Requests (§9) ──
create or replace function public.respond_request(request_id uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r public.requests;
  conn_id uuid;
  conv_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into r from public.requests where id = request_id for update;
  if r.id is null or r.to_user <> me then raise exception 'not_found'; end if;
  if r.status <> 'pending' or r.created_at < now() - interval '7 days' then raise exception 'request_closed'; end if;

  if not accept then
    update public.requests set status = 'declined', responded_at = now() where id = r.id;
    return null;
  end if;

  update public.requests set status = 'accepted', responded_at = now() where id = r.id;

  insert into public.connections (user_a, user_b)
  values (least(r.from_user, r.to_user), greatest(r.from_user, r.to_user))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a
  returning id into conn_id;

  insert into public.conversations (connection_id) values (conn_id)
  on conflict (connection_id) do update set connection_id = excluded.connection_id
  returning id into conv_id;

  return conv_id;
end $$;

create or replace function public.send_request(target_user uuid, request_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  target public.profiles;
  existing public.requests;
  incoming_id uuid;
  sent_hour int;
  sent_day int;
  hour_limit int;
  day_limit int;
  venue uuid;
  clean_note text := nullif(trim(request_note), '');
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if target_user = me then raise exception 'invalid_target'; end if;

  select * into target from public.profiles where id = target_user;
  if target.id is null or not target.onboarding_completed or private.is_blocked(me, target_user) then
    raise exception 'not_found';
  end if;
  if private.is_connected(me, target_user) then return 'connected'; end if;

  -- They already asked you → this is an accept
  select r.id into incoming_id from public.requests r
  where r.from_user = target_user and r.to_user = me and r.status = 'pending'
    and r.created_at > now() - interval '7 days';
  if incoming_id is not null then
    perform public.respond_request(incoming_id, true);
    return 'connected';
  end if;

  -- Rate limits (plan-aware so Circle Black can lift them later)
  select case when plan = 'black' then 15 else 5 end, case when plan = 'black' then 60 else 20 end
  into hour_limit, day_limit from public.profiles where id = me;

  select count(*) filter (where r.created_at > now() - interval '1 hour'),
         count(*) filter (where r.created_at > now() - interval '1 day')
  into sent_hour, sent_day
  from public.requests r where r.from_user = me;
  if sent_hour >= hour_limit or sent_day >= day_limit then raise exception 'rate_limited'; end if;

  if clean_note is not null and char_length(clean_note) > 140 then raise exception 'note_too_long'; end if;

  venue := case
    when private.present_venue(me) is not null and private.present_venue(me) = private.present_venue(target_user)
    then private.present_venue(me)
  end;

  select * into existing from public.requests r where r.from_user = me and r.to_user = target_user;
  if existing.id is not null then
    if existing.status in ('pending', 'declined') and existing.created_at > now() - interval '7 days' then
      return 'sent';  -- silent: never reveal a decline
    end if;
    update public.requests r
    set status = 'pending', note = clean_note, venue_id = venue, created_at = now(), responded_at = null
    where r.id = existing.id;
    return 'sent';
  end if;

  insert into public.requests (from_user, to_user, note, venue_id)
  values (me, target_user, clean_note, venue);
  return 'sent';
end $$;

create or replace function public.incoming_requests()
returns table (
  id uuid,
  from_user uuid,
  display_name text,
  is_initial boolean,
  age int,
  badges jsonb,
  compatibility int,
  note text,
  created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select r.id, p.id,
    case when r.venue_id is not null then p.first_name else upper(left(p.first_name, 1)) end,
    r.venue_id is null,
    private.age_of(p.dob), private.badges_json(p.id, 3),
    private.compatibility(auth.uid(), p.id), r.note, r.created_at
  from public.requests r
  join public.profiles p on p.id = r.from_user
  where r.to_user = auth.uid() and r.status = 'pending'
    and r.created_at > now() - interval '7 days'
    and not private.is_blocked(auth.uid(), p.id)
  order by r.created_at desc
$$;

-- ── Circle (§9) ──
create or replace function public.circle_people()
returns table (user_id uuid, first_name text, full_name text, photo_path text, connected_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, p.full_name,
    (select ph.storage_path from public.profile_photos ph
     where ph.user_id = p.id and ph.moderation_status = 'approved' order by ph.position limit 1),
    k.created_at
  from public.connections k
  join public.profiles p on p.id = case when k.user_a = auth.uid() then k.user_b else k.user_a end
  where auth.uid() in (k.user_a, k.user_b)
  order by k.created_at desc
$$;

create or replace function public.my_conversations()
returns table (
  conversation_id uuid,
  user_id uuid,
  first_name text,
  photo_path text,
  last_body text,
  last_type text,
  last_sender uuid,
  last_at timestamptz,
  unread int
)
language sql stable security definer set search_path = public as $$
  select c.id, p.id, p.first_name,
    (select ph.storage_path from public.profile_photos ph
     where ph.user_id = p.id and ph.moderation_status = 'approved' order by ph.position limit 1),
    m.body, m.type, m.sender_id, coalesce(m.created_at, c.created_at),
    (select count(*)::int from public.messages u
     where u.conversation_id = c.id and u.sender_id <> auth.uid() and u.read_at is null)
  from public.conversations c
  join public.connections k on k.id = c.connection_id
  join public.profiles p on p.id = case when k.user_a = auth.uid() then k.user_b else k.user_a end
  left join lateral (
    select body, type, sender_id, created_at from public.messages
    where conversation_id = c.id order by created_at desc limit 1
  ) m on true
  where auth.uid() in (k.user_a, k.user_b)
  order by coalesce(m.created_at, c.created_at) desc
$$;

create or replace function public.conversation_with(other uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select c.id from public.conversations c
  join public.connections k on k.id = c.connection_id
  where k.user_a = least(auth.uid(), other) and k.user_b = greatest(auth.uid(), other)
$$;

create or replace function public.mark_read(conversation uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_conversation_member(conversation, auth.uid()) then raise exception 'not_found'; end if;
  update public.messages set read_at = now()
  where conversation_id = conversation and sender_id <> auth.uid() and read_at is null;
end $$;

-- ── Safety (§9, §14) ──
create or replace function public.remove_from_circle(other uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.connections
  where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other);
$$;

create or replace function public.block_user(other uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'invalid_target'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), other) on conflict do nothing;
  perform public.remove_from_circle(other);
  update public.requests set status = 'declined', responded_at = now()
  where status = 'pending'
    and ((from_user = auth.uid() and to_user = other) or (from_user = other and to_user = auth.uid()));
end $$;

create or replace function public.unblock_user(other uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = other;
$$;

create or replace function public.blocked_users()
returns table (user_id uuid, first_name text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name, b.created_at
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc
$$;

create or replace function public.report_user(target uuid, reason text, content_id uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into public.reports (reporter_id, target_user_id, target_content_id, reason)
  values (auth.uid(), target, content_id, left(reason, 500));
$$;

-- ─────────────────────────────────────────────────────────────
-- Function privileges: API functions are for signed-in users only
-- ─────────────────────────────────────────────────────────────
-- `private` is not in the API's exposed schemas. RLS policies run as `authenticated`,
-- so that role gets USAGE plus EXECUTE on only the two membership checks policies need.
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_connected(uuid, uuid) to authenticated;
grant execute on function private.is_conversation_member(uuid, uuid) to authenticated;

do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'save_answer', 'complete_onboarding',
        'update_location', 'nearby_people', 'current_venue', 'venue_people', 'get_user_view',
        'respond_request', 'send_request', 'incoming_requests', 'circle_people', 'my_conversations',
        'conversation_with', 'mark_read', 'remove_from_circle', 'block_user', 'unblock_user',
        'blocked_users', 'report_user'
      )
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    execute format('grant execute on function %s to authenticated', fn.sig);
  end loop;
end $$;
