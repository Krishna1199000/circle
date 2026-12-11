-- Two artist charts from Spotify: India and worldwide. One row per artist per chart, so the same
-- artist can sit on both. The API server (service role) refreshes them every few hours.

alter table public.trending_artists add column if not exists chart text not null default 'india';
alter table public.trending_artists add column if not exists movement text;
alter table public.trending_artists add column if not exists spotify_url text;

alter table public.trending_artists drop constraint if exists trending_artists_chart_check;
alter table public.trending_artists add constraint trending_artists_chart_check check (chart in ('india', 'global'));

alter table public.trending_artists drop constraint if exists trending_artists_pkey;
alter table public.trending_artists add primary key (chart, id);

drop index if exists public.trending_artists_rank;
create index if not exists trending_artists_chart_rank on public.trending_artists (chart, rank);

-- The old list came from Apple Music; clear it so the app never mixes the two sources
delete from public.trending_artists;
