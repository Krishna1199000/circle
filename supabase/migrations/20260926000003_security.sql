-- Row Level Security, storage buckets and realtime.
-- Default posture: deny. Other users' data is only reachable through the SECURITY DEFINER
-- functions in 0002, which apply the limited/full view rules.

alter table public.profiles              enable row level security;
alter table public.profile_photos        enable row level security;
alter table public.onboarding_questions  enable row level security;
alter table public.user_answers          enable row level security;
alter table public.user_locations        enable row level security;
alter table public.location_pings        enable row level security;
alter table public.venues                enable row level security;
alter table public.events                enable row level security;
alter table public.venue_presence        enable row level security;
alter table public.badges                enable row level security;
alter table public.user_badges           enable row level security;
alter table public.requests              enable row level security;
alter table public.connections           enable row level security;
alter table public.blocks                enable row level security;
alter table public.reports               enable row level security;
alter table public.conversations         enable row level security;
alter table public.messages              enable row level security;
alter table public.posts                 enable row level security;
alter table public.post_media            enable row level security;
alter table public.likes                 enable row level security;
alter table public.comments              enable row level security;
alter table public.snaps                 enable row level security;
alter table public.snap_recipients       enable row level security;
alter table public.stories               enable row level security;
alter table public.story_views           enable row level security;
alter table public.compatibility_weights enable row level security;

-- ── Profiles: only your own row. Other people come through get_user_view(). ──
create policy "own profile: read" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "own profile: update" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Users may only edit safe columns. Plan and onboarding status are server-owned.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (first_name, full_name, city, bio, ghost_mode, show_at_venues, instagram_handle)
  on public.profiles to authenticated;

-- ── Photos ──
create policy "photos: read own or connected" on public.profile_photos
  for select to authenticated
  using (user_id = auth.uid() or (moderation_status = 'approved' and private.is_connected(auth.uid(), user_id)));
create policy "photos: add own" on public.profile_photos
  for insert to authenticated with check (user_id = auth.uid());
create policy "photos: reorder own" on public.profile_photos
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "photos: delete own" on public.profile_photos
  for delete to authenticated using (user_id = auth.uid());
revoke update on public.profile_photos from authenticated;
grant update (position) on public.profile_photos to authenticated;

-- ── Onboarding ──
create policy "questions: read active" on public.onboarding_questions
  for select to authenticated using (active);
create policy "answers: read own" on public.user_answers
  for select to authenticated using (user_id = auth.uid());
-- writes go through save_answer()

-- ── Location: no direct access at all (write via update_location, read never) ──
revoke all on public.user_locations, public.location_pings from anon, authenticated;

-- ── Venues & badges catalogue: readable by members ──
create policy "venues: read" on public.venues for select to authenticated using (true);
create policy "events: read" on public.events for select to authenticated using (true);
create policy "badges: read" on public.badges for select to authenticated using (true);
create policy "presence: read own" on public.venue_presence
  for select to authenticated using (user_id = auth.uid());
create policy "user badges: read own" on public.user_badges
  for select to authenticated using (user_id = auth.uid());

-- ── Requests: receivers see incoming. Senders never read rows (declines stay silent). ──
create policy "requests: read incoming" on public.requests
  for select to authenticated using (to_user = auth.uid());

-- ── Connections ──
create policy "connections: read own" on public.connections
  for select to authenticated using (auth.uid() in (user_a, user_b));

-- ── Safety ──
create policy "blocks: read own" on public.blocks
  for select to authenticated using (blocker_id = auth.uid());

-- ── Chat ──
create policy "conversations: members" on public.conversations
  for select to authenticated using (private.is_conversation_member(id, auth.uid()));
create policy "messages: members read" on public.messages
  for select to authenticated using (private.is_conversation_member(conversation_id, auth.uid()));
create policy "messages: members send" on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and private.is_conversation_member(conversation_id, auth.uid()));
revoke update, delete on public.messages from authenticated;  -- read receipts via mark_read()

-- ── Content (posts, reels, snaps, stories): policies live in 0005 with their helper functions ──

-- ─────────────────────────────────────────────────────────────
-- Storage: private buckets only, signed URLs only (§3)
-- Object paths are always "<user_id>/<file>"
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('profile-photos', 'profile-photos', false, 10485760,  array['image/jpeg', 'image/png', 'image/heic', 'image/webp']),
  ('chat-media',     'chat-media',     false, 10485760,  array['image/jpeg', 'image/png', 'image/heic', 'image/webp']),
  ('badge-proofs',   'badge-proofs',   false, 15728640,  array['image/jpeg', 'image/png', 'image/heic']),
  ('post-media',     'post-media',     false, 209715200, array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'video/mp4', 'video/quicktime']),
  ('snaps',          'snaps',          false, 52428800,  array['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime']),
  ('stories',        'stories',        false, 52428800,  array['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

-- Profile photos: owners manage their folder; connected users can read (so they can create signed URLs)
create policy "profile-photos: owner write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "profile-photos: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "profile-photos: owner or connected read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-photos' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or private.is_connected(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  );

-- Badge proofs: owner only (reviewed server-side with the service role)
create policy "badge-proofs: owner" on storage.objects
  for all to authenticated
  using (bucket_id = 'badge-proofs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'badge-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

-- Chat media: sender writes to their folder; path is "<sender>/<conversation_id>/<file>"
create policy "chat-media: sender write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and private.is_conversation_member(((storage.foldername(name))[2])::uuid, auth.uid())
  );
create policy "chat-media: members read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-media'
    and private.is_conversation_member(((storage.foldername(name))[2])::uuid, auth.uid())
  );


-- ─────────────────────────────────────────────────────────────
-- Realtime: chat and incoming requests (RLS applies to realtime too)
-- ─────────────────────────────────────────────────────────────
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.requests;
