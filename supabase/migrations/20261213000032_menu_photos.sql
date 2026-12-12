-- Menu photos anyone on Circle can add (like Zomato's): a picture of the printed menu at a bar or
-- restaurant. Menus aren't personal, so the bucket is public (fast, no signed links). Each photo is
-- filed under the Google place id and/or our venues row. Two reports hide a photo.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Write only into your own folder: <your id>/<file>
create policy "menu-photos: own folder write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "menu-photos: own folder delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create table if not exists public.venue_menu_photos (
  id uuid primary key default gen_random_uuid(),
  place_id text,
  venue_id uuid references public.venues (id) on delete cascade,
  path text not null,
  added_by uuid not null references auth.users (id) on delete cascade,
  reports int not null default 0,
  created_at timestamptz not null default now(),
  check (place_id is not null or venue_id is not null)
);
create index if not exists venue_menu_photos_place on public.venue_menu_photos (place_id, created_at desc);
create index if not exists venue_menu_photos_venue on public.venue_menu_photos (venue_id, created_at desc);
create index if not exists venue_menu_photos_by on public.venue_menu_photos (added_by, created_at desc);
alter table public.venue_menu_photos enable row level security;
-- No policies: read through menu_photos(), written through add_menu_photo() / remove_menu_photo().

create table if not exists public.venue_menu_photo_reports (
  photo_id uuid not null references public.venue_menu_photos (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, reporter)
);
alter table public.venue_menu_photo_reports enable row level security;

-- Our venues row and the Google place id, whichever was given, filled in from each other
create or replace function private.venue_keys(venue uuid, place text, out vid uuid, out pid text)
language plpgsql stable security definer set search_path = public as $$
begin
  vid := venue;
  pid := nullif(trim(coalesce(place, '')), '');
  if vid is null and pid is not null then
    select v.id into vid from public.venues v where v.place_provider_id = 'google:' || pid;
  end if;
  if pid is null and vid is not null then
    select substr(v.place_provider_id, 8) into pid from public.venues v where v.id = vid and v.place_provider_id like 'google:%';
  end if;
end $$;

create or replace function public.menu_photos(venue uuid default null, place text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k record;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into k from private.venue_keys(venue, place);
  if k.vid is null and k.pid is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'mine', m.added_by = me, 'created_at', m.created_at) order by m.created_at desc)
    from (
      select * from public.venue_menu_photos m
      where ((k.pid is not null and m.place_id = k.pid) or (k.vid is not null and m.venue_id = k.vid))
        and m.reports < 2
        and not private.is_blocked(me, m.added_by)
        and not exists (select 1 from public.venue_menu_photo_reports r where r.photo_id = m.id and r.reporter = me)
      order by m.created_at desc
      limit 40
    ) m
  ), '[]'::jsonb);
end $$;
grant execute on function public.menu_photos(uuid, text) to authenticated;

create or replace function public.add_menu_photo(venue uuid default null, place text default null, path text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k record;
  new_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if path is null or split_part(path, '/', 1) <> me::text then raise exception 'invalid_path'; end if;
  select * into k from private.venue_keys(venue, place);
  if k.vid is null and k.pid is null then raise exception 'unknown_venue'; end if;
  if (select count(*) from public.venue_menu_photos m where m.added_by = me and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.venue_menu_photos (place_id, venue_id, path, added_by)
  values (k.pid, k.vid, add_menu_photo.path, me)
  returning id into new_id;
  return new_id;
end $$;
grant execute on function public.add_menu_photo(uuid, text, text) to authenticated;

-- Your own photo, or any photo at a venue you run. Returns the file's path: Storage files can't be
-- deleted from SQL, so the app deletes its own file through the Storage API.
create or replace function public.remove_menu_photo(photo uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m public.venue_menu_photos;
begin
  select * into m from public.venue_menu_photos where id = photo;
  if m.id is null then return null; end if;
  if m.added_by <> me and not (m.venue_id is not null and private.club_role_ok(me, m.venue_id, true)) and not private.is_app_admin(me) then
    raise exception 'forbidden';
  end if;
  delete from public.venue_menu_photos where id = photo;
  return m.path;
end $$;
grant execute on function public.remove_menu_photo(uuid) to authenticated;

-- Hidden for you at once; hidden for everyone after two reports
create or replace function public.report_menu_photo(photo uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  insert into public.venue_menu_photo_reports (photo_id, reporter) values (photo, me) on conflict do nothing;
  if found then
    update public.venue_menu_photos set reports = reports + 1 where id = photo;
  end if;
end $$;
grant execute on function public.report_menu_photo(uuid) to authenticated;
