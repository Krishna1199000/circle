-- Top artists are now ranked by Spotify monthly listeners: keep the number with each row.
-- Run after 20261212000024_artist_charts.sql.

alter table public.trending_artists add column if not exists monthly_listeners bigint;

-- The rows so far were ranked by songs on the chart; clear them so the app never mixes the two
delete from public.trending_artists;
