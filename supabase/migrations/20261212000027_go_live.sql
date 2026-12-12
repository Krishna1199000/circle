-- Going live for real: the stream gets a row (so it shows under Live), everyone in your Circle
-- gets "X is live, join" (push + bell), and a heartbeat keeps it listed. A stream whose phone
-- stops checking in for 90 seconds (app killed, signal lost) drops off the list by itself.

alter table public.live_streams
  add column if not exists last_seen_at timestamptz not null default now(),
  alter column video set default '';

create index if not exists live_streams_open on public.live_streams (last_seen_at desc) where ended_at is null;

create or replace function public.start_live(title text, category text default 'Nightlife')
returns uuid language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  sid uuid;
  name text;
  recent boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if char_length(trim(coalesce(title, ''))) not between 1 and 80 then raise exception 'invalid_title'; end if;
  -- At most 6 starts an hour: stops anyone spamming their Circle with notifications
  if (select count(*) from public.live_streams s where s.host_id = me and s.started_at > now() - interval '1 hour') >= 6 then
    raise exception 'rate_limited';
  end if;

  -- One live at a time: close anything left open
  update public.live_streams s set ended_at = now() where s.host_id = me and s.ended_at is null;
  recent := exists (select 1 from public.live_streams s where s.host_id = me and s.started_at > now() - interval '30 minutes');

  insert into public.live_streams (host_id, title, category, video, thumbnail)
  values (me, trim(title), coalesce(nullif(trim(category), ''), 'Nightlife'), '', '')
  returning id into sid;

  -- Tell the squad, unless they already heard about a live from you in the last half hour
  if not recent then
    select first_name into name from public.profiles where id = me;
    perform private.notify(
      case when c.user_a = me then c.user_b else c.user_a end,
      name || ' is live',
      trim(title) || ' · Tap to join',
      '/vlogs/live/' || sid,
      null,
      'live')
    from public.connections c
    where me in (c.user_a, c.user_b)
      and not private.is_blocked(c.user_a, c.user_b);
  end if;
  return sid;
end $$;

-- Every ~20 s from the host's phone; also carries the audience count the host sees
create or replace function public.live_heartbeat(id uuid, viewers int default 0)
returns boolean language sql security definer set search_path = public as $$
  update public.live_streams s
  set last_seen_at = now(), viewers = greatest(0, least(coalesce(live_heartbeat.viewers, 0), 100000))
  where s.id = live_heartbeat.id and s.host_id = auth.uid() and s.ended_at is null
  returning true
$$;

create or replace function public.end_live(id uuid)
returns void language sql security definer set search_path = public as $$
  update public.live_streams s set ended_at = now()
  where s.id = end_live.id and s.host_id = auth.uid() and s.ended_at is null
$$;

-- Listed while the host's phone is still checking in; your squad's lives first
create or replace function public.live_streams()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.live_json(s, auth.uid())
           order by private.is_connected(auth.uid(), s.host_id) desc, s.viewers desc, s.started_at desc), '[]'::jsonb)
  from public.live_streams s
  where s.ended_at is null and s.last_seen_at > now() - interval '90 seconds'
    and not private.is_blocked(auth.uid(), s.host_id)
$$;

create or replace function public.live_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.live_streams;
begin
  select * into s from public.live_streams x
  where x.id = live_detail.id and x.ended_at is null and x.last_seen_at > now() - interval '90 seconds';
  if s.id is null or private.is_blocked(auth.uid(), s.host_id) then raise exception 'not_found'; end if;
  return private.live_json(s, auth.uid());
end $$;

revoke all on function public.start_live(text, text), public.live_heartbeat(uuid, int), public.end_live(uuid) from public, anon;
grant execute on function public.start_live(text, text), public.live_heartbeat(uuid, int), public.end_live(uuid),
  public.live_streams(), public.live_detail(uuid) to authenticated;
