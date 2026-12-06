/**
 * Trending artists, from free public sources (no keys):
 *   Apple Music "most played" songs in India → who's topping the charts. An artist's rank comes from all
 *     their songs on the Top 100 (higher places count more), not just their single best song.
 *   Deezer → the artist's photo (1000 px). Deezer's fan counts are tiny in India, so they aren't shown.
 *   iTunes Search (India store) → their popular songs, with 30 s previews
 * The list is also saved to Supabase (public.trending_artists) so the app reads it instantly.
 */
const { cached, HOUR } = require('./cache');

const CHART_URL = 'https://rss.marketingtools.apple.com/api/v2/in/music/most-played/100/songs.json';

const slug = (name) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

/** "Cheema Y & Gur Sidhu" / "Sai Abhyankkar, Tippu & Arun Srinivasan" → each name */
const splitArtists = (s) =>
  s
    .split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?)\s*/i)
    .map((n) => n.trim())
    .filter((n) => n.length >= 2);

async function getJson(url, tries = 2) {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'Circle/1.0' } });
  if (res.ok) return res.json();
  // Apple's chart feed sometimes answers 502 once; a second try usually works
  if (tries > 1 && res.status >= 500) return getJson(url, tries - 1);
  throw new Error(`${new URL(url).host}: ${res.status}`);
}

/** India's most-played songs right now (Apple Music), refreshed every 6 hours. */
const songs = () =>
  cached('apple:in:songs', 6 * HOUR, async () => {
    const body = await getJson(CHART_URL);
    return (body.feed?.results ?? []).map((r, i) => ({
      rank: i + 1,
      title: r.name.replace(/\s*\((?:From|feat\.)[^)]*\)/gi, '').trim(),
      artists: splitArtists(r.artistName),
      artwork: r.artworkUrl100?.replace('100x100bb', '1000x1000bb') ?? '',
      genre: r.genres?.[0]?.name ?? null,
      url: r.url,
    }));
  });

const norm = (name) => name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Artist names by chart strength: each song gives (101 − rank) points to its lead artist and half that to
 * anyone featured, so someone with five songs in the Top 20 outranks a one-off at #9.
 */
async function chartNames() {
  const list = await songs();
  const score = new Map();
  for (const s of list) {
    s.artists.forEach((name, i) => {
      const k = norm(name);
      const cur = score.get(k) ?? { name, points: 0, best: s.rank };
      cur.points += Math.round((101 - s.rank) * (i === 0 ? 1 : 0.5));
      cur.best = Math.min(cur.best, s.rank);
      score.set(k, cur);
    });
  }
  return [...score.values()].sort((a, b) => b.points - a.points || a.best - b.best).map((v) => v.name);
}

/** The artist's photo: among exact name matches, the one with the most fans (avoids same-name strangers). */
const deezerArtist = (name) =>
  cached(`deezer:artist2:${norm(name)}`, 7 * 24 * HOUR, async () => {
    const body = await getJson(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=10`);
    const exact = (body.data ?? []).filter((a) => norm(a.name) === norm(name)).sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
    // A placeholder picture (no real photo) has an empty md5
    if (!exact || !exact.picture_xl || /\/artist\/\/|\/images\/artist\/\//.test(exact.picture_xl)) return { id: exact?.id ?? null, picture: null };
    return { id: exact.id, picture: exact.picture_xl };
  });

async function card(name, rank) {
  const chart = await songs();
  const hits = chart.filter((s) => s.artists.some((a) => norm(a) === norm(name)));
  const dz = await deezerArtist(name).catch(() => null);
  return {
    id: slug(name),
    name,
    rank,
    image: dz?.picture || hits[0]?.artwork || '',
    genre: hits[0]?.genre ?? null,
    top_song: hits[0]?.title ?? null,
    chart_songs: hits.length,
    peak: hits[0]?.rank ?? null,
  };
}

/** Top 30 artists in India right now (one cached list: instant after the first build). */
const trending = () =>
  cached('artists:trending:v2', 3 * HOUR, async () => {
    const names = (await chartNames()).slice(0, 30);
    const items = await Promise.all(names.map((n, i) => card(n, i + 1)));
    persist(items).catch((err) => console.warn('[artists] could not save to Supabase:', err.message));
    return items;
  });

/** Mirrors the list into public.trending_artists (service role), replacing the old one. */
async function persist(items) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !items.length) return;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const now = new Date().toISOString();
  const rows = items.map((a) => ({
    id: a.id,
    rank: a.rank,
    name: a.name,
    image: a.image,
    genre: a.genre,
    top_song: a.top_song,
    chart_songs: a.chart_songs,
    peak: a.peak,
    score: 0,
    updated_at: now,
  }));
  const up = await fetch(`${url}/rest/v1/trending_artists?on_conflict=id`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
  if (!up.ok) throw new Error(`upsert ${up.status}: ${await up.text()}`);
  // Anyone who dropped off the chart
  await fetch(`${url}/rest/v1/trending_artists?updated_at=lt.${encodeURIComponent(now)}`, { method: 'DELETE', headers });
}

// Build the list as soon as the server starts, then keep it fresh, so nobody waits on Apple or Deezer
setTimeout(() => trending().catch(() => undefined), 3000).unref?.();
setInterval(() => trending().catch(() => undefined), 3 * HOUR).unref?.();


/** One artist: chart position, their songs on the chart, Deezer top tracks. */
async function detail(id) {
  const names = await chartNames();
  const index = names.findIndex((n) => slug(n) === id);
  if (index === -1) return null;
  const name = names[index];
  const base = await card(name, index + 1);
  const chart = (await songs()).filter((s) => s.artists.some((a) => norm(a) === norm(name)));
  // Their most popular songs in the Indian store, with 30 s previews (Deezer hides top tracks in India)
  const top = await cached(`itunes:top2:${norm(name)}`, 24 * HOUR, async () => {
    const body = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=song&country=in&limit=10&attribute=artistTerm`);
    // artistTerm also matches people with similar names: keep songs actually credited to this artist
    return (body.results ?? []).filter((t) => norm(t.artistName ?? '').includes(norm(name))).map((t) => ({
      title: t.trackName,
      album: t.collectionName ?? null,
      artwork: t.artworkUrl100?.replace('100x100bb', '600x600bb') ?? null,
      preview: t.previewUrl || null,
      duration_s: t.trackTimeMillis ? Math.round(t.trackTimeMillis / 1000) : null,
      url: t.trackViewUrl ?? null,
    }));
  }).catch(() => []);
  return {
    ...base,
    chart: chart.map((s) => ({ rank: s.rank, title: s.title, artwork: s.artwork, url: s.url })),
    top_tracks: top,
  };
}

module.exports = { trending, detail, chartNames, slug };
