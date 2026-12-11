/**
 * Top artists, two charts, both from Spotify (no keys):
 *   Worldwide → Spotify's own "Weekly Top Artists: Global" (top 50), from the public endpoint behind
 *     charts.spotify.com. Exactly Spotify's list, with their photos and artist links.
 *   India → Spotify's "Weekly Top Artists: India" needs a signed-in Spotify account, so it is built from
 *     Spotify's weekly India Top 200 *songs* (as republished on kworb.net): every song gives points to its
 *     lead artist (half to anyone featured), higher places worth more. That tracks Spotify's India artist
 *     chart closely but is not an exact copy of it.
 *   Photos for India artists come from Spotify's public oEmbed endpoint.
 * If a Spotify source is down, India falls back to the Apple Music India chart (the old method), so the
 * section is never empty. iTunes Search (India store) still supplies popular songs with 30 s previews.
 * Both lists are saved to Supabase (public.trending_artists, one row per artist per chart).
 */
const { cached, HOUR } = require('./cache');

const SPOTIFY_CHARTS = 'https://charts-spotify-com-service.spotify.com/public/v0/charts';
const KWORB_INDIA = 'https://kworb.net/spotify/country/in_weekly.html';
const UA = 'Mozilla/5.0 (compatible; CircleApp/1.1)';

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
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA } });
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

// ── Spotify: worldwide ────────────────────────────────────────────

/** The charts.spotify.com front page data: Global weekly top songs, albums and artists. */
const spotifyPublic = () =>
  cached('spotify:charts:public', 6 * HOUR, async () => {
    const body = await getJson(SPOTIFY_CHARTS);
    const charts = body.chartEntryViewResponses ?? [];
    if (!charts.length) throw new Error('spotify charts: empty');
    return charts;
  });

const chartByAlias = async (alias) => (await spotifyPublic()).find((c) => c.displayChart?.chartMetadata?.alias === alias);
const idFromUri = (uri) => (uri ?? '').split(':').pop() ?? '';

/** Spotify's movement marker → a word the app can show ('up', 'down', 'same', 'new'). */
function movement(status) {
  switch (status) {
    case 'MOVED_UP':
      return 'up';
    case 'MOVED_DOWN':
      return 'down';
    case 'NEW_ENTRY':
    case 'RE_ENTRY':
      return 'new';
    default:
      return 'same';
  }
}

/** Weekly Top Songs: Global (top 50), to show which of an artist's songs are charting worldwide. */
async function globalSongs() {
  const chart = await chartByAlias('REGIONAL_GLOBAL_WEEKLY');
  return (chart?.entries ?? []).map((e) => {
    const t = e.trackMetadata ?? {};
    const id = idFromUri(t.trackUri);
    return {
      rank: e.chartEntryData?.currentRank ?? 0,
      title: t.trackName ?? '',
      artists: (t.artists ?? []).map((a) => a.name),
      artwork: t.displayImageUri ?? '',
      url: id ? `https://open.spotify.com/track/${id}` : '',
    };
  });
}

/** Weekly Top Artists: Global, exactly as Spotify publishes it. */
async function globalList() {
  const chart = await chartByAlias('ARTIST_GLOBAL_WEEKLY');
  const entries = chart?.entries ?? [];
  if (!entries.length) throw new Error('spotify: no global artist chart');
  const songsNow = await globalSongs().catch(() => []);
  return entries.slice(0, 50).map((e) => {
    const a = e.artistMetadata ?? {};
    const name = a.artistName ?? '';
    const id = idFromUri(a.artistUri);
    const hits = songsNow.filter((s) => s.artists.some((n) => norm(n) === norm(name)));
    return {
      id: slug(name),
      board: 'global',
      name,
      rank: e.chartEntryData?.currentRank ?? 0,
      image: a.displayImageUri ?? '',
      genre: null,
      top_song: hits[0]?.title ?? null,
      chart_songs: hits.length,
      peak: hits[0]?.rank ?? null,
      movement: movement(e.chartEntryData?.entryStatus),
      spotify_url: id ? `https://open.spotify.com/artist/${id}` : null,
      songs: hits,
    };
  });
}

// ── Spotify: India ────────────────────────────────────────────────

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

const ARTIST_LINK = /href="\.\.\/artist\/(\w+)\.html">([^<]+)<\/a>/g;

/** Spotify's weekly India Top 200 songs (kworb.net mirrors it), refreshed every 6 hours. */
const indiaSongs = () =>
  cached('spotify:in:weekly-songs', 6 * HOUR, async () => {
    const res = await fetch(KWORB_INDIA, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`kworb: ${res.status}`);
    const html = await res.text();
    const rows = [];
    for (const tr of html.split(/<tr>/).slice(1)) {
      const rank = Number(/^<td class="np">(\d+)<\/td>/.exec(tr)?.[1]);
      const cell = /<td class="text mp"><div>([\s\S]*?)<\/div><\/td>/.exec(tr)?.[1];
      if (!rank || !cell) continue;
      const at = cell.indexOf('href="../track/');
      if (at < 0) continue;
      const leadHtml = cell.slice(0, at);
      const rest = cell.slice(at);
      const track = /href="\.\.\/track\/(\w+)\.html">([^<]+)<\/a>/.exec(rest);
      const lead = [...leadHtml.matchAll(ARTIST_LINK)].map((m) => ({ id: m[1], name: decode(m[2]), lead: true }));
      const featured = [...rest.matchAll(ARTIST_LINK)].map((m) => ({ id: m[1], name: decode(m[2]), lead: false }));
      if (!lead.length || !track) continue;
      rows.push({
        rank,
        title: decode(track[2]).replace(/\s*\((?:From|feat\.)[^)]*\)/gi, '').trim(),
        artists: [...lead, ...featured],
        url: `https://open.spotify.com/track/${track[1]}`,
      });
    }
    // A page that changed shape would parse to almost nothing: treat that as a failure, not a chart
    if (rows.length < 50) throw new Error(`kworb: parsed only ${rows.length} rows`);
    return rows;
  });

/** The artist's Spotify photo, from the public oEmbed endpoint (no key). */
const spotifyPhoto = (artistId) =>
  cached(`spotify:photo:${artistId}`, 7 * 24 * HOUR, async () => {
    const r = await getJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/artist/${artistId}`)}`);
    return r.thumbnail_url ?? null;
  });

/**
 * India's top artists from Spotify's India Top 200: a song at #1 is worth 200 points to its lead
 * artist(s), #200 worth 1; featured artists get half. Many strong songs beat one big hit, as on
 * Spotify's own artist chart.
 */
async function indiaList() {
  const songsNow = await indiaSongs();
  const score = new Map();
  for (const s of songsNow) {
    for (const a of s.artists) {
      const cur = score.get(a.id) ?? { id: a.id, name: a.name, points: 0, songs: [] };
      cur.points += Math.round((201 - s.rank) * (a.lead ? 1 : 0.5));
      cur.songs.push(s);
      score.set(a.id, cur);
    }
  }
  const top = [...score.values()].sort((a, b) => b.points - a.points || a.songs[0].rank - b.songs[0].rank).slice(0, 30);
  return Promise.all(
    top.map(async (a, i) => {
      const photo = await spotifyPhoto(a.id).catch(() => null);
      const dz = photo ? null : await deezerArtist(a.name).catch(() => null);
      const best = [...a.songs].sort((x, y) => x.rank - y.rank);
      return {
        id: slug(a.name),
        board: 'india',
        name: a.name,
        rank: i + 1,
        image: photo || dz?.picture || '',
        genre: null,
        top_song: best[0]?.title ?? null,
        chart_songs: best.length,
        peak: best[0]?.rank ?? null,
        movement: null,
        spotify_url: `https://open.spotify.com/artist/${a.id}`,
        songs: best.map((s) => ({ rank: s.rank, title: s.title, artwork: '', url: s.url })),
      };
    }),
  );
}

// ── Apple Music India (fallback only) ─────────────────────────────

/**
 * Artist names by chart strength on Apple Music India: each song gives (101 − rank) points to its lead
 * artist and half that to anyone featured.
 */
async function appleNames() {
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

async function appleList() {
  const names = (await appleNames()).slice(0, 30);
  const chart = await songs();
  return Promise.all(
    names.map(async (name, i) => {
      const hits = chart.filter((s) => s.artists.some((a) => norm(a) === norm(name)));
      const dz = await deezerArtist(name).catch(() => null);
      return {
        id: slug(name),
        board: 'india',
        name,
        rank: i + 1,
        image: dz?.picture || hits[0]?.artwork || '',
        genre: hits[0]?.genre ?? null,
        top_song: hits[0]?.title ?? null,
        chart_songs: hits.length,
        peak: hits[0]?.rank ?? null,
        movement: null,
        spotify_url: null,
        songs: hits.map((s) => ({ rank: s.rank, title: s.title, artwork: s.artwork, url: s.url })),
      };
    }),
  );
}

// ── The two charts ────────────────────────────────────────────────

const strip = ({ songs: _songs, ...card }) => card;

/** India's top 30 on Spotify (Apple Music India if Spotify's data can't be reached). */
const india = () =>
  cached('artists:india:v3', 3 * HOUR, async () => {
    const items = await indiaList().catch((err) => {
      console.warn('[artists] Spotify India unavailable, using Apple Music India:', err.message);
      return appleList();
    });
    persist('india', items).catch((err) => console.warn('[artists] could not save India chart:', err.message));
    return items;
  });

/** Spotify's worldwide top 50. */
const global = () =>
  cached('artists:global:v1', 3 * HOUR, async () => {
    const items = await globalList();
    persist('global', items).catch((err) => console.warn('[artists] could not save global chart:', err.message));
    return items;
  });

/** Cards for one chart (what the list screens show). */
const trending = async (chart = 'india') => (chart === 'global' ? await global() : await india()).map(strip);

/** India's artist names in chart order: used to rank gigs by who's popular (liveEvents.js). */
const chartNames = async () => (await india()).map((a) => a.name);

/** Mirrors one chart into public.trending_artists (service role), replacing that chart's old rows. */
async function persist(chart, items) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !items.length) return;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const now = new Date().toISOString();
  const rows = items.map((a) => ({
    chart,
    id: a.id,
    rank: a.rank,
    name: a.name,
    image: a.image,
    genre: a.genre,
    top_song: a.top_song,
    chart_songs: a.chart_songs,
    peak: a.peak,
    movement: a.movement,
    spotify_url: a.spotify_url,
    score: 0,
    updated_at: now,
  }));
  const up = await fetch(`${url}/rest/v1/trending_artists?on_conflict=chart,id`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
  if (!up.ok) throw new Error(`upsert ${up.status}: ${await up.text()}`);
  // Anyone who dropped off this chart
  await fetch(`${url}/rest/v1/trending_artists?chart=eq.${chart}&updated_at=lt.${encodeURIComponent(now)}`, { method: 'DELETE', headers });
}

// Build both lists as soon as the server starts, then keep them fresh, so nobody waits on the sources
const refresh = () => Promise.allSettled([india(), global()]);
setTimeout(() => refresh(), 3000).unref?.();
setInterval(() => refresh(), 3 * HOUR).unref?.();

/** One artist: where they are on a chart, their charting songs, popular songs with previews. */
async function detail(id, chart) {
  const order = chart === 'global' ? [global, india] : [india, global];
  let found = null;
  for (const load of order) {
    const list = await load().catch(() => []);
    found = list.find((a) => a.id === id) ?? null;
    if (found) break;
  }
  if (!found) return null;
  const name = found.name;
  // Their most popular songs in the Indian store, with 30 s previews (Spotify needs a key for this)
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
  const { songs: charting, ...card } = found;
  return { ...card, chart: charting.map((s) => ({ rank: s.rank, title: s.title, artwork: s.artwork, url: s.url })), top_tracks: top };
}

module.exports = { trending, detail, chartNames, slug };
