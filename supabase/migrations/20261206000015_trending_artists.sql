-- Trending artists, kept in the database so the app loads them instantly. The API server refreshes
-- this from the Apple Music India chart every few hours (service role); signed-in users read it.
create table if not exists public.trending_artists (
  id           text primary key,
  rank         int not null,
  name         text not null,
  image        text not null default '',
  genre        text,
  top_song     text,
  chart_songs  int not null default 0,
  peak         int,
  score        int not null default 0,
  updated_at   timestamptz not null default now()
);
create index if not exists trending_artists_rank on public.trending_artists (rank);

alter table public.trending_artists enable row level security;
drop policy if exists "trending_artists: read" on public.trending_artists;
create policy "trending_artists: read" on public.trending_artists for select to authenticated using (true);
grant select on public.trending_artists to authenticated;

-- The sender of a chat photo may remove its file (used by delete_message)
drop policy if exists "chat-media: sender delete" on storage.objects;
create policy "chat-media: sender delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
