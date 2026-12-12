-- Video memes (Reels style) alongside picture memes, and a 30-day life for web memes: the feed
-- keeps moving, so anything from the web older than a month is removed (unless someone saved it).

alter table public.memes
  add column if not exists video       text check (video ~ '^https://'),
  add column if not exists video_mp4   text check (video_mp4 ~ '^https://'),
  add column if not exists media_w     int,
  add column if not exists media_h     int,
  add column if not exists duration_s  numeric;

create or replace function private.meme_json(m public.memes, viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id, 'image', m.image, 'top', m.top_text, 'bottom', m.bottom_text, 'template_id', m.template_id, 'tag', m.tag,
    'author', case when m.author_id is null
      then jsonb_build_object('id', m.source, 'name', m.source, 'photo', null, 'is_me', false)
      else private.author_json(viewer, m.author_id) end,
    'laughs', (select count(*) from public.meme_laughs l where l.meme_id = m.id),
    'laughed', exists (select 1 from public.meme_laughs l where l.meme_id = m.id and l.user_id = viewer),
    'shares', 0,
    'comment_count', (select count(*) from public.meme_comments c where c.meme_id = m.id),
    'saved', exists (select 1 from public.meme_saves s where s.meme_id = m.id and s.user_id = viewer),
    'created_at', m.created_at,
    'external', case when m.author_id is null
      then jsonb_build_object('title', m.title, 'source', m.source, 'link', m.source_link) end,
    'video', case when coalesce(m.video, m.video_mp4) is not null
      then jsonb_build_object('hls', m.video, 'mp4', m.video_mp4, 'width', m.media_w, 'height', m.media_h, 'duration', m.duration_s) end
  )
$$;

-- Server only: replace the trending mix. items = [{external_id, image, title, source, link, tag,
-- video?, video_mp4?, width?, height?, duration?}] in feed order.
create or replace function public.sync_web_memes(items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  insert into public.memes (author_id, image, title, source, source_link, external_id, tag, web_rank, video, video_mp4, media_w, media_h, duration_s)
  select null, i->>'image', left(coalesce(i->>'title', ''), 300), left(i->>'source', 60),
         case when i->>'link' ~ '^https://' then i->>'link' end, i->>'external_id', i->>'tag', (ord)::int,
         case when i->>'video' ~ '^https://' then i->>'video' end,
         case when i->>'video_mp4' ~ '^https://' then i->>'video_mp4' end,
         nullif(i->>'width', '')::int, nullif(i->>'height', '')::int, nullif(i->>'duration', '')::numeric
  from jsonb_array_elements(items) with ordinality as t(i, ord)
  where i->>'image' ~ '^https://' and coalesce(i->>'external_id', '') <> '' and coalesce(i->>'source', '') <> ''
  on conflict (external_id) do update
    set image = excluded.image, title = excluded.title, tag = excluded.tag, web_rank = excluded.web_rank,
        -- Video links from Reddit carry a token that expires: always keep the newest
        video = excluded.video, video_mp4 = excluded.video_mp4,
        media_w = excluded.media_w, media_h = excluded.media_h, duration_s = excluded.duration_s;
  get diagnostics n = row_count;

  update public.memes m set web_rank = null
  where m.author_id is null and m.web_rank is not null
    and m.external_id not in (select i->>'external_id' from jsonb_array_elements(items) i where i->>'external_id' is not null);

  -- Out of the mix for 3 days and nobody touched it: gone
  delete from public.memes m
  where m.author_id is null and m.web_rank is null and m.created_at < now() - interval '3 days'
    and not exists (select 1 from public.meme_laughs l where l.meme_id = m.id)
    and not exists (select 1 from public.meme_saves s where s.meme_id = m.id)
    and not exists (select 1 from public.meme_comments c where c.meme_id = m.id);

  -- A month old: gone from the feed whatever happened to it, kept only for people who saved it
  update public.memes m set web_rank = null
  where m.author_id is null and m.web_rank is not null and m.created_at < now() - interval '30 days';
  delete from public.memes m
  where m.author_id is null and m.created_at < now() - interval '30 days'
    and not exists (select 1 from public.meme_saves s where s.meme_id = m.id);
  return n;
end $$;
revoke all on function public.sync_web_memes(jsonb) from public, anon, authenticated;
grant execute on function public.sync_web_memes(jsonb) to service_role;
