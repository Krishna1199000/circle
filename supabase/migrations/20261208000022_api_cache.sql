-- Durable cache for external API responses (places, movies, artists, live events): the API server's
-- own cache.js keeps a fast in-memory copy, but that's wiped on every Render redeploy and, on the
-- free plan, every time the service sleeps from inactivity and a request wakes it back up. Backing
-- it with the database too means those resets don't force every cached answer to be re-fetched (and
-- re-billed, for paid upstreams like Google Places) the next time someone asks.
--
-- Only the server (service role, via SUPABASE_SECRET_KEY) ever reads or writes this: no policies
-- are granted to authenticated or anon, so RLS denies them by default.
create table if not exists public.api_cache (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.api_cache enable row level security;
