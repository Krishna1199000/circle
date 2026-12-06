-- Profile photos are visible before a connection (product decision, 2026-10-18).
-- Still private until a request is accepted: full name, Instagram, username, chat.
-- Blocks still hide everything both ways, and only approved (moderated) photos are shown.

-- ── Photo rows ──
drop policy if exists "photos: read own or connected" on public.profile_photos;
create policy "photos: read own or approved" on public.profile_photos
  for select to authenticated
  using (
    user_id = auth.uid()
    or (moderation_status = 'approved' and not private.is_blocked(auth.uid(), user_id))
  );

-- ── Photo files (signed URLs need read access on the object) ──
drop policy if exists "profile-photos: owner or connected read" on storage.objects;
create policy "profile-photos: owner or not blocked read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-photos' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.profile_photos ph
        where ph.storage_path = storage.objects.name
          and ph.moderation_status = 'approved'
          and not private.is_blocked(auth.uid(), ph.user_id)
      )
    )
  );

-- ── The one serializer: the limited view now carries approved photos ──
create or replace function public.get_user_view(target uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb := private.get_user_view_base(target);
begin
  if v->>'view' = 'full' then
    v := v || jsonb_build_object('username', (select p.username from public.profiles p where p.id = target));
  else
    v := v || jsonb_build_object('photos', coalesce((
      select jsonb_agg(ph.storage_path order by ph.position)
      from public.profile_photos ph
      where ph.user_id = target and ph.moderation_status = 'approved'
    ), '[]'::jsonb));
  end if;
  return v;
end $$;
