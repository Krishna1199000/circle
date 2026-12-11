/**
 * Top artists by Spotify monthly listeners, two charts (no keys):
 *   Worldwide → the 50 artists with the most Spotify monthly listeners (kworb.net republishes the
 *     figure from every artist's Spotify page, daily).
 *   India → Spotify publishes one worldwide listener count per artist, never a per-country one. So the
 *     India chart is: Indian (South Asian) artists with a song on Spotify's weekly India Top 200 right
 *     now, ranked by their monthly listeners. International stars charting in India are left out; an
 *     artist's home country comes from MusicBrainz, looked up by their Spotify ID.
 *   Photos come from Spotify's public oEmbed endpoint.
 * If a Spotify source is down, India falls back to the Apple Music India chart (the old method), so the
 * section is never empty. iTunes Search (India store) still supplies popular songs with 30 s previews.
 * Both lists are saved to Supabase (public.trending_artists, one row per artist per chart).
 */
const { cached, remember, HOUR } = require('./cache');

const SPOTIFY_CHARTS = 'https://charts-spotify-com-service.spotify.com/public/v0/charts';
const KWORB_INDIA = 'https://kworb.net/spotify/country/in_weekly.html';
const KWORB_LISTENERS = 'https://kworb.net/spotify/listeners.html';
const UA = 'Mozilla/5.0 (compatible; CircleApp/1.1)';
// MusicBrainz asks every client to name itself and give a way to reach it
const MB_UA = 'CircleApp/1.1 ( https://circle-ectg.onrender.com )';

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

/** Artist names on Spotify's Weekly Top Artists: Global, a hint that someone is an international act. */
async function globalArtistNames() {
  const chart = await chartByAlias('ARTIST_GLOBAL_WEEKLY').catch(() => null);
  return new Set((chart?.entries ?? []).map((e) => norm(e.artistMetadata?.artistName ?? '')));
}

// ── Spotify: monthly listeners ────────────────────────────────────

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

const LISTENER_ROW =
  /<td>(\d+)<\/td><td class="text"><div><a href="artist\/(\w+)_songs\.html">([^<]+)<\/a><\/div><\/td><td>([\d,]+)<\/td><td>(-?[\d,]+)<\/td>/g;
const count = (s) => Number(s.replace(/,/g, ''));

/**
 * The 2,500 artists with the most Spotify monthly listeners, biggest first (kworb.net copies the number
 * from each artist's Spotify page every day). Refreshed every 6 hours.
 */
const listeners = () =>
  cached('spotify:listeners', 6 * HOUR, async () => {
    const res = await fetch(KWORB_LISTENERS, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`kworb listeners: ${res.status}`);
    const html = await res.text();
    const rows = [...html.matchAll(LISTENER_ROW)].map((m) => ({ id: m[2], name: decode(m[3]), listeners: count(m[4]), change: count(m[5]) }));
    // A page that changed shape would parse to almost nothing: treat that as a failure, not a chart
    if (rows.length < 500) throw new Error(`kworb listeners: parsed only ${rows.length} rows`);
    return rows.sort((a, b) => b.listeners - a.listeners);
  });

// ── MusicBrainz: where an artist is from ──────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// MusicBrainz allows one request a second: every lookup waits its turn in this queue
let mbQueue = Promise.resolve();
function musicbrainz(path) {
  const run = mbQueue.then(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(attempt ? 2500 : 1100);
      const res = await fetch(`https://musicbrainz.org/ws/2/${path}`, { headers: { 'User-Agent': MB_UA, Accept: 'application/json' } });
      if (res.status === 404) return null;
      if (res.ok) return res.json();
      if (res.status !== 503) throw new Error(`musicbrainz: ${res.status}`);
    }
    throw new Error('musicbrainz: busy');
  });
  mbQueue = run.catch(() => {});
  return run;
}

/**
 * The artist's home country as an ISO code ('IN', 'CA'…), or '' if MusicBrainz doesn't know. Found by
 * their Spotify link first (exact), else by an exact-name search. Kept for 30 days.
 */
const homeCountry = (spotifyId, name) =>
  cached(`mb:country:${spotifyId}`, 30 * 24 * HOUR, async () => {
    const link = await musicbrainz(`url?resource=${encodeURIComponent(`https://open.spotify.com/artist/${spotifyId}`)}&inc=artist-rels&fmt=json`);
    const linked = link?.relations?.find((r) => r.artist)?.artist;
    if (linked) return linked.country ?? '';
    const found = await musicbrainz(`artist?query=${encodeURIComponent(`artist:"${name}"`)}&limit=5&fmt=json`);
    const same = (found?.artists ?? []).find((a) => norm(a.name) === norm(name) && (a.score ?? 0) >= 90);
    return same?.country ?? '';
  });

// India, Pakistan, Bangladesh, Nepal, Sri Lanka: the artists Indian listeners think of as their own
const SOUTH_ASIA = new Set(['IN', 'PK', 'BD', 'NP', 'LK']);

// ── Spotify: India ────────────────────────────────────────────────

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

/** Spotify photo, else Deezer's. */
async function photoFor(id, name) {
  const photo = await spotifyPhoto(id).catch(() => null);
  if (photo) return photo;
  const dz = await deezerArtist(name).catch(() => null);
  return dz?.picture || '';
}

/** Listener count + daily change → the card fields both charts share. */
const listenerFields = (a) => ({
  monthly_listeners: a.listeners,
  movement: a.change > 0 ? 'up' : a.change < 0 ? 'down' : 'same',
  spotify_url: `https://open.spotify.com/artist/${a.id}`,
});

/** The 50 artists with the most Spotify monthly listeners worldwide. */
async function globalList() {
  const top = (await listeners()).slice(0, 50);
  const songsNow = await globalSongs().catch(() => []);
  return Promise.all(
    top.map(async (a, i) => {
      const hits = songsNow.filter((s) => s.artists.some((n) => norm(n) === norm(a.name)));
      return {
        id: slug(a.name),
        board: 'global',
        name: a.name,
        rank: i + 1,
        image: await photoFor(a.id, a.name),
        genre: null,
        top_song: hits[0]?.title ?? null,
        chart_songs: hits.length,
        peak: hits[0]?.rank ?? null,
        ...listenerFields(a),
        songs: hits,
      };
    }),
  );
}

// Lookups that hadn't finished when India's list was last built (they keep going in the background)
let indiaUnsure = false;
const LOOKUP_BUDGET_MS = 15_000;

/**
 * Indian artists on Spotify's India Top 200 this week, ranked by their Spotify monthly listeners.
 * International acts are left out: by MusicBrainz's home country where it's known, otherwise by
 * whether they're on Spotify's global weekly artist chart (Indian artists rarely are, bar the biggest,
 * whom MusicBrainz knows).
 */
async function indiaList() {
  const [songsNow, everyone, worldNames] = await Promise.all([indiaSongs(), listeners(), globalArtistNames()]);
  const reach = new Map(everyone.map((a) => [a.id, a]));
  const charting = new Map();
  for (const s of songsNow) {
    for (const a of s.artists) {
      const cur = charting.get(a.id) ?? { id: a.id, name: a.name, songs: [] };
      cur.songs.push(s);
      charting.set(a.id, cur);
    }
  }
  const ranked = [...charting.values()]
    .filter((a) => reach.has(a.id))
    .map((a) => ({ ...a, ...reach.get(a.id), name: a.name }))
    .sort((a, b) => b.listeners - a.listeners);

  // Look up home countries in listener order until 30 Indian artists are found. Don't keep the list
  // waiting on MusicBrainz past the budget: anyone not looked up yet is left out for now (rather than
  // risk an international act), their lookup carries on, and the list is rebuilt once it's done.
  const deadline = Date.now() + LOOKUP_BUDGET_MS;
  const kept = [];
  let unsure = false;
  for (const a of ranked.slice(0, 80)) {
    if (kept.length >= 30) break;
    const lookup = homeCountry(a.id, a.name).catch(() => null);
    // Past the budget, only answers already cached (they resolve before a zero-length timer)
    const home = await Promise.race([lookup, sleep(Math.max(deadline - Date.now(), 0)).then(() => null)]);
    if (home === null) {
      unsure = true;
      continue;
    }
    // '' = MusicBrainz doesn't know them: count them as Indian unless they're on the global artist chart
    if (home ? SOUTH_ASIA.has(home) : !worldNames.has(norm(a.name))) kept.push(a);
  }
  indiaUnsure = unsure;
  // Too short to show (lookups still running on a cold start, or the sources changed shape): the
  // caller uses Apple Music India until the rebuild
  if (kept.length < 10) throw new Error(`only ${kept.length} Indian artists confirmed so far`);

  return Promise.all(
    kept.map(async (a, i) => {
      const best = [...a.songs].sort((x, y) => x.rank - y.rank);
      return {
        id: slug(a.name),
        board: 'india',
        name: a.name,
        rank: i + 1,
        image: await photoFor(a.id, a.name),
        genre: null,
        top_song: best[0]?.title ?? null,
        chart_songs: best.length,
        peak: best[0]?.rank ?? null,
        ...listenerFields(a),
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
        monthly_listeners: null,
        spotify_url: null,
        songs: hits.map((s) => ({ rank: s.rank, title: s.title, artwork: s.artwork, url: s.url })),
      };
    }),
  );
}

// ── The two charts ────────────────────────────────────────────────

const strip = ({ songs: _songs, ...card }) => card;

const INDIA_KEY = 'artists:india:v4';
let settling = false;
let rebuilds = 0;

async function buildIndia() {
  const items = await indiaList().catch((err) => {
    console.warn('[artists] Spotify India unavailable, using Apple Music India:', err.message);
    return appleList();
  });
  persist('india', items).catch((err) => console.warn('[artists] could not save India chart:', err.message));
  if (!indiaUnsure) rebuilds = 0;
  else if (!settling && rebuilds < 5) {
    // Some home-country lookups were still running: rebuild in 2 minutes, when they've landed (at most
    // 5 times in a row, so a MusicBrainz outage doesn't keep us asking it every 2 minutes)
    settling = true;
    rebuilds++;
    setTimeout(async () => {
      settling = false;
      const fresh = await buildIndia().catch(() => null);
      if (fresh) remember(INDIA_KEY, fresh);
    }, 2 * 60 * 1000).unref?.();
  }
  return items;
}

/** India's top 30 by Spotify monthly listeners (Apple Music India if Spotify's data can't be reached). */
const india = () => cached(INDIA_KEY, 3 * HOUR, buildIndia);

/** The worldwide top 50 by Spotify monthly listeners. */
const global = () =>
  cached('artists:global:v2', 3 * HOUR, async () => {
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
    monthly_listeners: a.monthly_listeners ?? null,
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
