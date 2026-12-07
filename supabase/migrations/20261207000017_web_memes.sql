-- Trending memes from the open web, stored as real memes so the feed loads straight from the database
-- (no wait on the API server) and laughs, saves, comments and sharing work on them like on Circle memes.
-- The API server (server/memes.js) refreshes them every 2 hours through public.sync_web_memes.
--
-- A web meme has no Circle author: author_id is null and `source` names where it came from (e.g. r/memes).
-- Its captions are part of the picture, so top/bottom text stay empty and the post title goes in `title`.

alter table public.memes alter column author_id drop not null;
alter table public.memes
  add column source       text check (char_length(source) <= 60),
  add column source_link  text check (source_link ~ '^https://'),
  add column external_id  text,
  add column title        text not null default '' check (char_length(title) <= 300),
  -- Position in the latest trending mix; null once a meme drops out of it
  add column web_rank     int;
alter table public.memes add constraint memes_external_id_key unique (external_id);
alter table public.memes add constraint memes_author_or_source check (author_id is not null or (source is not null and external_id is not null));
create index memes_web_rank on public.memes (web_rank) where web_rank is not null;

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
      then jsonb_build_object('title', m.title, 'source', m.source, 'link', m.source_link) end
  )
$$;

-- Circle memes first (newest first), then the current trending mix in order.
-- 'mine' and 'saved' work as before; web memes can be saved.
create or replace function public.memes_feed(tag text default 'all')
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(private.meme_json(m, auth.uid())
    order by (m.author_id is null), case when m.author_id is not null then m.created_at end desc nulls last, m.web_rank nulls last, m.created_at desc), '[]'::jsonb)
  from (
    select m.* from public.memes m
    where (m.author_id is null or not private.is_blocked(auth.uid(), m.author_id))
      and (memes_feed.tag is null or memes_feed.tag = 'all'
           or (memes_feed.tag = 'saved' and exists (select 1 from public.meme_saves s where s.meme_id = m.id and s.user_id = auth.uid()))
           or (memes_feed.tag = 'mine' and m.author_id = auth.uid())
           or m.tag = memes_feed.tag)
      -- In the main feed, only web memes still in the trending mix
      and (m.author_id is not null or m.web_rank is not null or memes_feed.tag = 'saved')
    order by (m.author_id is null), case when m.author_id is not null then m.created_at end desc nulls last, m.web_rank nulls last, m.created_at desc
    limit 300
  ) m
$$;

create or replace function public.meme_detail(id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  m public.memes;
begin
  select * into m from public.memes x where x.id = meme_detail.id;
  if m.id is null or (m.author_id is not null and private.is_blocked(auth.uid(), m.author_id)) then raise exception 'not_found'; end if;
  return private.meme_json(m, auth.uid());
end $$;

-- Comments on web memes too; only Circle authors get notified
create or replace function public.add_meme_comment(id uuid, body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c public.meme_comments;
  m public.memes;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into m from public.memes x where x.id = add_meme_comment.id;
  if m.id is null or (m.author_id is not null and private.is_blocked(me, m.author_id)) then raise exception 'not_found'; end if;
  insert into public.meme_comments (meme_id, user_id, body) values (add_meme_comment.id, me, trim(add_meme_comment.body)) returning * into c;
  if m.author_id is not null and m.author_id <> me then
    perform private.notify(m.author_id, 'New comment on your meme', left(c.body, 80), '/memes/' || add_meme_comment.id, null, 'meme');
  end if;
  return private.meme_comment_json(c, me);
end $$;

-- Server only: replace the trending mix. items = [{external_id, image, title, source, link, tag}] in feed order.
-- Memes that drop out leave the feed; after 3 days they're deleted unless someone laughed, saved or commented.
create or replace function public.sync_web_memes(items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  insert into public.memes (author_id, image, title, source, source_link, external_id, tag, web_rank)
  select null, i->>'image', left(coalesce(i->>'title', ''), 300), left(i->>'source', 60),
         case when i->>'link' ~ '^https://' then i->>'link' end, i->>'external_id', i->>'tag', (ord)::int
  from jsonb_array_elements(items) with ordinality as t(i, ord)
  where i->>'image' ~ '^https://' and coalesce(i->>'external_id', '') <> '' and coalesce(i->>'source', '') <> ''
  on conflict (external_id) do update
    set image = excluded.image, title = excluded.title, tag = excluded.tag, web_rank = excluded.web_rank;
  get diagnostics n = row_count;

  update public.memes m set web_rank = null
  where m.author_id is null and m.web_rank is not null
    and m.external_id not in (select i->>'external_id' from jsonb_array_elements(items) i where i->>'external_id' is not null);

  delete from public.memes m
  where m.author_id is null and m.web_rank is null and m.created_at < now() - interval '3 days'
    and not exists (select 1 from public.meme_laughs l where l.meme_id = m.id)
    and not exists (select 1 from public.meme_saves s where s.meme_id = m.id)
    and not exists (select 1 from public.meme_comments c where c.meme_id = m.id);
  return n;
end $$;
revoke all on function public.sync_web_memes(jsonb) from public, anon, authenticated;
grant execute on function public.sync_web_memes(jsonb) to service_role;
