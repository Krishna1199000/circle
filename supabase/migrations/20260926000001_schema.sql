-- Circle schema (claude.md §12), adapted to Supabase:
--   * users live in auth.users; profiles.id references them
--   * helper functions live in the non-exposed `private` schema
--   * all location data uses PostGIS geography and is never returned to clients raw

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;

-- ─────────────────────────────────────────────────────────────
-- Profiles
-- ─────────────────────────────────────────────────────────────
create table public.profiles (
  id                          uuid primary key references auth.users (id) on delete cascade,
  first_name                  text check (char_length(first_name) between 1 and 40),
  full_name                   text check (char_length(full_name) between 1 and 80),
  dob                         date,
  gender                      text check (gender in ('woman', 'man', 'nonbinary')),
  interested_in               text[] not null default '{}',
  city                        text check (char_length(city) <= 80),
  bio                         text check (char_length(bio) <= 300),
  ghost_mode                  boolean not null default false,
  show_at_venues              boolean not null default true,
  -- Plain username, no verification. Only visible to connected users (they can follow you on Instagram).
  instagram_handle            text check (instagram_handle ~ '^[a-z0-9._]{1,30}$'),
  onboarding_completed        boolean not null default false,
  plan                        text not null default 'free' check (plan in ('free', 'black')),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

create table public.profile_photos (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  storage_path       text not null,
  position           smallint not null default 0,
  -- TODO(moderation): switch the default to 'pending' once the moderation function (Rekognition) is live
  moderation_status  text not null default 'approved' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at         timestamptz not null default now()
);
create index profile_photos_user on public.profile_photos (user_id, position);

-- ─────────────────────────────────────────────────────────────
-- Onboarding (questions are data, not code)
-- ─────────────────────────────────────────────────────────────
create table public.onboarding_questions (
  id        uuid primary key default gen_random_uuid(),
  key       text not null unique,
  -- Lines Circle "says", one at a time. May contain {first_name}.
  prompts   text[] not null,
  type      text not null check (type in ('text', 'date', 'single', 'multi', 'slider', 'photos')),
  -- [{ "value": "club", "label": "Club" }]
  options   jsonb not null default '[]',
  -- profile_field, placeholder, min, max, min_label, max_label, reply, exclusive, min_count
  meta      jsonb not null default '{}',
  position  int not null,
  active    boolean not null default true
);

create table public.user_answers (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  question_id  uuid not null references public.onboarding_questions (id) on delete cascade,
  answer       jsonb not null,
  updated_at   timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- ─────────────────────────────────────────────────────────────
-- Location
-- ─────────────────────────────────────────────────────────────
create table public.user_locations (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  geog        extensions.geography(Point, 4326) not null,
  accuracy_m  real,
  is_mocked   boolean not null default false,
  updated_at  timestamptz not null default now()
);
create index user_locations_geog on public.user_locations using gist (geog);
create index user_locations_updated on public.user_locations (updated_at);

-- Short retention (7 days) — only kept as badge / check-in proof
create table public.location_pings (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  geog         extensions.geography(Point, 4326) not null,
  accuracy_m   real,
  is_mocked    boolean not null default false,
  recorded_at  timestamptz not null default now()
);
create index location_pings_user_time on public.location_pings (user_id, recorded_at desc);
create index location_pings_geog on public.location_pings using gist (geog);

-- ─────────────────────────────────────────────────────────────
-- Venues & events
-- ─────────────────────────────────────────────────────────────
create table public.venues (
  id                 uuid primary key default gen_random_uuid(),
  place_provider_id  text unique,
  name               text not null,
  category           text not null check (category in ('club', 'bar', 'restaurant', 'cafe', 'concert_venue', 'lounge', 'event')),
  geog               extensions.geography(Point, 4326) not null,
  geofence           extensions.geography(Polygon, 4326),
  radius_m           int not null default 50,
  city               text,
  address            text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index venues_geog on public.venues using gist (geog);
create index venues_geofence on public.venues using gist (geofence);

create table public.events (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues (id) on delete cascade,
  name       text not null,
  category   text not null,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  check (ends_at > starts_at)
);
create index events_venue_time on public.events (venue_id, starts_at);

create table public.venue_presence (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  venue_id      uuid not null references public.venues (id) on delete cascade,
  entered_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '3 hours',
  status        text not null default 'here' check (status in ('here', 'left'))
);
create index venue_presence_live on public.venue_presence (venue_id, status, last_seen_at);
create unique index venue_presence_one_active on public.venue_presence (user_id) where status = 'here';

-- ─────────────────────────────────────────────────────────────
-- Badges
-- ─────────────────────────────────────────────────────────────
create table public.badges (
  id        uuid primary key default gen_random_uuid(),
  type      text not null check (type in ('event', 'venue', 'collection')),
  venue_id  uuid references public.venues (id) on delete set null,
  event_id  uuid references public.events (id) on delete set null,
  name      text not null,
  subtitle  text,                 -- e.g. "Mumbai · Jan 2026"
  tier      text check (tier in ('visited', 'regular', 'insider')),
  icon_key  text not null default 'star'  -- maps to a glyph in the app
);
create unique index badges_venue_tier on public.badges (venue_id, tier) where type = 'venue';
create unique index badges_event on public.badges (event_id) where type = 'event';
create unique index badges_collection on public.badges (name) where type = 'collection';

create table public.user_badges (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  badge_id           uuid not null references public.badges (id) on delete cascade,
  status             text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  confidence         numeric(4, 3),
  proof_media_path   text,
  proof_captured_at  timestamptz,
  proof_geog         extensions.geography(Point, 4326),
  proof_hash         text,             -- SHA-256 of the proof photo; blocks reused images
  verified_at        timestamptz,
  created_at         timestamptz not null default now(),
  unique (user_id, badge_id)
);
create index user_badges_proof_hash on public.user_badges (proof_hash);

-- ─────────────────────────────────────────────────────────────
-- Requests, connections, safety
-- ─────────────────────────────────────────────────────────────
create table public.requests (
  id            uuid primary key default gen_random_uuid(),
  from_user     uuid not null references public.profiles (id) on delete cascade,
  to_user       uuid not null references public.profiles (id) on delete cascade,
  note          text check (char_length(note) <= 140),
  venue_id      uuid references public.venues (id) on delete set null,  -- sent from venue mode → first name is visible
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  unique (from_user, to_user),
  check (from_user <> to_user)
);
create index requests_incoming on public.requests (to_user, status, created_at desc);

create table public.connections (
  id          uuid primary key default gen_random_uuid(),
  user_a      uuid not null references public.profiles (id) on delete cascade,
  user_b      uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (user_a, user_b),
  check (user_a < user_b)
);
create index connections_b on public.connections (user_b);

create table public.blocks (
  blocker_id  uuid not null references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table public.reports (
  id                 uuid primary key default gen_random_uuid(),
  reporter_id        uuid not null references public.profiles (id) on delete cascade,
  target_user_id     uuid references public.profiles (id) on delete cascade,
  target_content_id  uuid,
  reason             text not null check (char_length(reason) <= 500),
  status             text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at         timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- Chat
-- ─────────────────────────────────────────────────────────────
create table public.conversations (
  id             uuid primary key default gen_random_uuid(),
  connection_id  uuid not null unique references public.connections (id) on delete cascade,
  created_at     timestamptz not null default now()
);

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_id        uuid not null references public.profiles (id) on delete cascade,
  type             text not null default 'text' check (type in ('text', 'image', 'share')),
  body             text check (char_length(body) <= 2000),
  media_path       text,
  created_at       timestamptz not null default now(),
  read_at          timestamptz
);
create index messages_conversation_time on public.messages (conversation_id, created_at desc);

-- ─────────────────────────────────────────────────────────────
-- Content (Phase 3 — schema now so storage/RLS are designed together)
-- ─────────────────────────────────────────────────────────────
create table public.posts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  type               text not null check (type in ('photo', 'reel')),
  caption            text check (char_length(caption) <= 2200),
  venue_id           uuid references public.venues (id) on delete set null,
  badge_id           uuid references public.badges (id) on delete set null,
  moderation_status  text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at         timestamptz not null default now()
);

create table public.post_media (
  id                  uuid primary key default gen_random_uuid(),
  post_id             uuid not null references public.posts (id) on delete cascade,
  url_or_playback_id  text not null,   -- storage path in post-media
  poster_path         text,            -- still frame for reels
  media_type          text not null default 'photo' check (media_type in ('photo', 'video')),
  width               int,
  height              int,
  duration_s          real,
  position            smallint not null default 0
);

create table public.likes (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  post_id     uuid not null references public.posts (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) <= 500),
  created_at  timestamptz not null default now()
);

create table public.snaps (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  media_key   text not null,
  media_type  text not null check (media_type in ('photo', 'video')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);

create table public.snap_recipients (
  snap_id        uuid not null references public.snaps (id) on delete cascade,
  recipient_id   uuid not null references public.profiles (id) on delete cascade,
  viewed_at      timestamptz,
  screenshot_at  timestamptz,
  primary key (snap_id, recipient_id)
);

create table public.stories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  media_key   text not null,
  media_type  text not null default 'photo' check (media_type in ('photo', 'video')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours'
);

create table public.story_views (
  story_id   uuid not null references public.stories (id) on delete cascade,
  viewer_id  uuid not null references public.profiles (id) on delete cascade,
  viewed_at  timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- ─────────────────────────────────────────────────────────────
-- Matching config
-- ─────────────────────────────────────────────────────────────
create table public.compatibility_weights (
  key     text primary key,
  weight  numeric(4, 3) not null check (weight >= 0)
);
