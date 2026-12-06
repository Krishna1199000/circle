/**
 * Movies in Indian theatres, from TMDB (free key: themoviedb.org → Settings → API).
 *   TMDB_KEY   either the v3 "API Key" or the v4 "API Read Access Token" (starts with eyJ)
 */
const { cached, HOUR } = require('./cache');

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const REGION = 'IN';

const configured = () => !!process.env.TMDB_KEY;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch with retries: TMDB connections drop now and then, and it throttles with 429 */
async function get(url, init, tries = 3) {
  try {
    const res = await fetch(url, init);
    if ((res.status === 429 || res.status >= 500) && tries > 1) {
      await wait(600);
      return get(url, init, tries - 1);
    }
    return res;
  } catch (err) {
    if (tries <= 1) throw err;
    await wait(600);
    return get(url, init, tries - 1);
  }
}

async function tmdb(pathname, params = {}) {
  const key = process.env.TMDB_KEY;
  const bearer = key.startsWith('eyJ');
  const qs = new URLSearchParams({ language: 'en-IN', ...params, ...(bearer ? {} : { api_key: key }) });
  const res = await get(`${BASE}${pathname}?${qs}`, { headers: bearer ? { Authorization: `Bearer ${key}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`tmdb: ${body.status_message ?? res.status}`);
  return body;
}

const genres = () =>
  cached('tmdb:genres', 30 * 24 * HOUR, async () => {
    const body = await tmdb('/genre/movie/list');
    return Object.fromEntries((body.genres ?? []).map((g) => [g.id, g.name]));
  });

const LANGS = { hi: 'Hindi', en: 'English', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', kn: 'Kannada', mr: 'Marathi', bn: 'Bengali', pa: 'Punjabi', ko: 'Korean', ja: 'Japanese' };

function card(m, names) {
  return {
    id: `tmdb-${m.id}`,
    title: m.title,
    poster: m.poster_path ? `${IMG}/w500${m.poster_path}` : '',
    backdrop: m.backdrop_path ? `${IMG}/w1280${m.backdrop_path}` : '',
    rating: m.vote_count >= 20 ? Math.round(m.vote_average * 10) / 10 : null,
    votes: m.vote_count,
    release_date: m.release_date || null,
    language: LANGS[m.original_language] ?? m.original_language?.toUpperCase() ?? null,
    genres: (m.genre_ids ?? []).map((g) => names[g]).filter(Boolean),
    overview: m.overview ?? '',
    popularity: m.popularity ?? 0,
  };
}

async function list(kind) {
  const names = await genres();
  const body = await tmdb(`/movie/${kind}`, { region: REGION, page: '1' });
  return (body.results ?? []).filter((m) => m.poster_path).map((m) => card(m, names));
}

/** Languages that get their own shelf, in the order the app shows them */
const SHELVES = ['hi', 'en', 'ta', 'te', 'ml', 'kn', 'pa', 'mr', 'bn'];
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Released in Indian theatres in a language: now (last ~6 weeks) or coming (next 4 months). */
async function discover(lang, when) {
  const names = await genres();
  const range = when === 'now' ? { 'release_date.gte': day(-45), 'release_date.lte': day(0) } : { 'release_date.gte': day(1), 'release_date.lte': day(120) };
  const pages = lang === 'hi' || lang === 'en' ? ['1', '2'] : ['1'];
  const bodies = await Promise.all(
    pages.map((page) =>
      tmdb('/discover/movie', { region: REGION, with_release_type: '2|3', with_original_language: lang, sort_by: 'popularity.desc', page, ...range }),
    ),
  );
  return bodies.flatMap((b) => b.results ?? []).filter((m) => m.poster_path).map((m) => card(m, names));
}

const dedupe = (list) => {
  const seen = new Set();
  return list.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
};

/**
 * In theatres now and coming soon, across languages: Hindi, English, Tamil, Telugu, Malayalam and more,
 * each with its own list, plus TMDB's general India lists. Every movie carries its `language`.
 */
const home = () =>
  cached('tmdb:home:v2', 12 * HOUR, async () => {
    const [now, soon, ...shelves] = await Promise.all([
      list('now_playing').catch(() => []),
      list('upcoming').catch(() => []),
      // One language at a time: TMDB throttles bursts of parallel requests
      (async () => {
        const out = [];
        for (const lang of SHELVES) {
          const warn = (err) => (console.warn('[movies]', lang, err.message), []);
          out.push(await Promise.all([discover(lang, 'now').catch(warn), discover(lang, 'soon').catch(warn)]));
        }
        return out;
      })(),
    ]).then(([n, s, shelves]) => [n, s, ...shelves]);
    const today = day(0);
    const byPopularity = (a, b) => b.popularity - a.popularity;
    const byDate = (a, b) => (a.release_date < b.release_date ? -1 : 1);
    const allNow = dedupe([...shelves.flatMap(([n]) => n), ...now]).filter((m) => !m.release_date || m.release_date <= today);
    const allSoon = dedupe([...shelves.flatMap(([, s]) => s), ...soon]).filter((m) => m.release_date && m.release_date > today);
    const languages = SHELVES.map((code) => LANGS[code]).filter((label) => allNow.some((m) => m.language === label) || allSoon.some((m) => m.language === label));
    return { now_playing: allNow.sort(byPopularity), upcoming: allSoon.sort(byDate), languages };
  });

async function detail(id) {
  const tmdbId = /^tmdb-(\d+)$/.exec(id)?.[1];
  if (!tmdbId) return null;
  return cached(`tmdb:movie:${tmdbId}`, 24 * HOUR, async () => {
    const m = await tmdb(`/movie/${tmdbId}`, { append_to_response: 'credits,videos,release_dates,watch/providers' });
    const trailer =
      (m.videos?.results ?? []).find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ??
      (m.videos?.results ?? []).find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    const cert = (m.release_dates?.results ?? []).find((r) => r.iso_3166_1 === REGION)?.release_dates?.find((d) => d.certification)?.certification ?? null;
    const providers = m['watch/providers']?.results?.[REGION];
    return {
      ...card({ ...m, genre_ids: [] }, {}),
      genres: (m.genres ?? []).map((g) => g.name),
      tagline: m.tagline || null,
      runtime_min: m.runtime || null,
      certification: cert,
      cast: (m.credits?.cast ?? []).slice(0, 10).map((c) => ({
        name: c.name,
        character: c.character,
        photo: c.profile_path ? `${IMG}/w342${c.profile_path}` : null,
      })),
      director: (m.credits?.crew ?? []).find((c) => c.job === 'Director')?.name ?? null,
      trailer_url: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
      streaming: (providers?.flatrate ?? []).map((p) => p.provider_name),
      watch_url: providers?.link ?? null,
      tickets_url: `https://in.bookmyshow.com/explore/movies?q=${encodeURIComponent(m.title)}`,
    };
  });
}

async function search(q) {
  const names = await genres();
  return cached(`tmdb:q:${q.toLowerCase()}`, 12 * HOUR, async () => {
    const body = await tmdb('/search/movie', { query: q, region: REGION });
    return (body.results ?? []).filter((m) => m.poster_path).slice(0, 12).map((m) => card(m, names));
  });
}

module.exports = { configured, home, detail, search };
