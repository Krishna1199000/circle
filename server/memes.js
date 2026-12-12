/**
 * Trending memes for the Memes feed, so there's always plenty to scroll alongside what people on Circle make.
 * Pictures: meme-api.com (free, no key), which serves image posts from Reddit. Videos: Reddit's API (needs a free
 * app key, see below) and Lemmy. NSFW and spoiler posts are dropped. Subreddits are mixed round-robin so desi
 * memes and global ones alternate; the database drops web memes after 30 days.
 */
const { cached, HOUR } = require('./cache');

const SUBS = [
  { sub: 'IndianDankMemes', label: 'desi' },
  { sub: 'memes', label: 'trending' },
  { sub: 'indiameme', label: 'desi' },
  { sub: 'wholesomememes', label: 'wholesome' },
  { sub: 'dankmemes', label: 'dank' },
  { sub: 'me_irl', label: 'relatable' },
  { sub: 'bollywoodmemes', label: 'bollywood' },
];

const IMAGE = /^https:\/\/(i\.redd\.it|i\.imgur\.com)\/[\w-]+\.(jpe?g|png|gif|webp)$/i;
/** Words we don't want on a dating app's home feed, even when the post isn't flagged NSFW */
const BLOCK = /\b(nsfw|porn|sex|nude|naked|rape|suicide|kill yourself|kys|slur|nazi|hitler|gore|dead body)\b/i;

/** The biggest Reddit preview up to ~1080px wide: sharp on phones, far lighter than the original upload. */
function bestImage(m) {
  if (/\.gif$/i.test(m.url)) return m.url;
  const previews = Array.isArray(m.preview) ? m.preview : [];
  const sized = previews
    .map((u) => ({ u, w: Number(/[?&]width=(\d+)/.exec(u)?.[1] ?? 0) }))
    .filter((p) => p.w > 0 && p.w <= 1080)
    .sort((a, b) => b.w - a.w);
  return sized[0]?.w >= 640 ? sized[0].u : m.url;
}

async function fromSub({ sub, label }) {
  try {
    const res = await fetch(`https://meme-api.com/gimme/${sub}/50`, { headers: { 'User-Agent': 'circle-app' } });
    if (!res.ok) return [];
    const body = await res.json();
    return (body.memes ?? [])
      .filter((m) => !m.nsfw && !m.spoiler && IMAGE.test(m.url) && !BLOCK.test(m.title ?? ''))
      .map((m) => ({
        id: `ext-${(/\/comments\/(\w+)/.exec(m.postLink ?? '')?.[1] ?? m.url.split('/').pop().split('.')[0])}`,
        image: bestImage(m),
        title: String(m.title ?? '').slice(0, 200),
        source: `r/${m.subreddit || sub}`,
        link: m.postLink ?? null,
        tag: label,
        ups: Number(m.ups) || 0,
      }));
  } catch {
    return [];
  }
}

/** Round-robin across subreddits, most-upvoted first within each, no repeats. */
function mix(lists) {
  const queues = lists.map((l) => [...l].sort((a, b) => b.ups - a.ups));
  const seen = new Set();
  const out = [];
  while (queues.some((q) => q.length)) {
    for (const q of queues) {
      const m = q.shift();
      if (!m || seen.has(m.id) || seen.has(m.image)) continue;
      seen.add(m.id);
      seen.add(m.image);
      out.push(m);
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// Video memes (Reels). Reddit only answers apps with a key now: create a free one at
// reddit.com/prefs/apps (type "script" or "installed app") and set REDDIT_CLIENT_ID (and
// REDDIT_CLIENT_SECRET for a script app). Without it, video comes only from Lemmy.
// ─────────────────────────────────────────────────────────────
const VIDEO_SUBS = [
  { sub: 'IndianDankMemes', label: 'desi' },
  { sub: 'dankvideos', label: 'dank' },
  { sub: 'MemeVideos', label: 'trending' },
  { sub: 'indiameme', label: 'desi' },
  { sub: 'funnyvideos', label: 'funny' },
  { sub: 'IndianMeyMeys', label: 'desi' },
];
const MAX_VIDEO_S = 90;
const UA = 'server:circle-memes:v1.0';

let redditToken = null;
async function redditAuth() {
  const id = process.env.REDDIT_CLIENT_ID;
  if (!id) return null;
  if (redditToken && redditToken.expires > Date.now() + 60_000) return redditToken.value;
  const secret = process.env.REDDIT_CLIENT_SECRET ?? '';
  const body = secret
    ? 'grant_type=client_credentials'
    : 'grant_type=https%3A%2F%2Foauth.reddit.com%2Fgrants%2Finstalled_client&device_id=DO_NOT_TRACK_THIS_DEVICE';
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body,
  });
  if (!res.ok) throw new Error(`reddit auth ${res.status}`);
  const j = await res.json();
  redditToken = { value: j.access_token, expires: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return redditToken.value;
}

/** Sharpest Reddit preview up to ~1080px wide, for the still shown before the video plays. */
function poster(post) {
  const img = post.preview?.images?.[0];
  if (!img) return /^https:\/\//.test(post.thumbnail ?? '') ? post.thumbnail : null;
  const sizes = [...(img.resolutions ?? []), img.source].filter((s) => s?.url && s.width <= 1080).sort((a, b) => b.width - a.width);
  return sizes[0]?.url ?? img.source?.url ?? null;
}

async function videosFromReddit({ sub, label }, token) {
  try {
    const res = await fetch(`https://oauth.reddit.com/r/${sub}/top?t=day&limit=50&raw_json=1`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA },
    });
    if (!res.ok) return [];
    const body = await res.json();
    return (body.data?.children ?? [])
      .map((c) => c.data)
      .filter((p) => p && p.is_video && !p.over_18 && !p.spoiler && p.secure_media?.reddit_video && !BLOCK.test(p.title ?? ''))
      .map((p) => {
        const v = p.secure_media.reddit_video;
        return {
          id: `rv-${p.id}`,
          image: poster(p),
          title: String(p.title ?? '').slice(0, 200),
          source: `r/${p.subreddit || sub}`,
          link: `https://www.reddit.com${p.permalink}`,
          tag: label,
          ups: Number(p.ups) || 0,
          // HLS carries the sound; the MP4 fallback is silent but plays in every browser
          video: v.hls_url ?? null,
          video_mp4: v.fallback_url ?? null,
          width: v.width ?? null,
          height: v.height ?? null,
          duration: v.duration ?? null,
        };
      })
      .filter((m) => m.image && (m.video || m.video_mp4) && (m.duration ?? 0) <= MAX_VIDEO_S);
  } catch {
    return [];
  }
}

/** Lemmy (open, no key): the few video posts in its meme communities. */
const LEMMY = ['memes@lemmy.world', 'funny@sh.itjust.works', 'dankmemes@lemmy.world'];
async function videosFromLemmy(community) {
  try {
    const res = await fetch(`https://lemmy.world/api/v3/post/list?community_name=${encodeURIComponent(community)}&sort=TopWeek&limit=50`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const body = await res.json();
    return (body.posts ?? [])
      .map((x) => x.post)
      .filter((p) => p && !p.nsfw && /^https:\/\/[^\s]+\.mp4(\?|$)/i.test(p.url ?? '') && /^https:\/\//.test(p.thumbnail_url ?? '') && !BLOCK.test(p.name ?? ''))
      .map((p) => ({
        id: `lv-${p.id}`,
        image: p.thumbnail_url,
        title: String(p.name ?? '').slice(0, 200),
        source: `lemmy · ${community.split('@')[0]}`,
        link: p.ap_id ?? null,
        tag: 'trending',
        ups: 0,
        video: null,
        video_mp4: p.url,
        width: null,
        height: null,
        duration: null,
      }));
  } catch {
    return [];
  }
}

async function videoMemes() {
  let token = null;
  try {
    token = await redditAuth();
  } catch (err) {
    console.warn('[memes]', err.message);
  }
  const lists = await Promise.all([...(token ? VIDEO_SUBS.map((s) => videosFromReddit(s, token)) : []), ...LEMMY.map(videosFromLemmy)]);
  return mix(lists);
}

/** Pictures with a video every third post, like a Reels-heavy feed that still has plenty to read. */
function interleave(images, videos) {
  const out = [];
  let v = 0;
  images.forEach((m, i) => {
    out.push(m);
    if (i % 2 === 1 && v < videos.length) out.push(videos[v++]);
  });
  return out.concat(videos.slice(v));
}

async function buildMix() {
  const [images, videos] = await Promise.all([Promise.all(SUBS.map(fromSub)).then(mix), videoMemes()]);
  return interleave(images, videos);
}

const trending = () =>
  cached('memes:trending:v2', 2 * HOUR, async () => {
    const items = await buildMix();
    if (items.length < 10) throw new Error('memes: too few');
    persist(items).catch((err) => console.warn('[memes] could not save to Supabase:', err.message));
    return items;
  });

/** Stores the mix as web memes in public.memes (service role), so the app reads them from the database. */
async function persist(items) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !items.length) return;
  const res = await fetch(`${url}/rest/v1/rpc/sync_web_memes`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: items.map((m) => ({
        external_id: m.id,
        image: m.image,
        title: m.title,
        source: m.source,
        link: m.link,
        tag: m.tag,
        video: m.video ?? null,
        video_mp4: m.video_mp4 ?? null,
        width: m.width ?? null,
        height: m.height ?? null,
        duration: m.duration ?? null,
      })),
    }),
  });
  if (!res.ok) throw new Error(`sync ${res.status}: ${await res.text()}`);
}

/** Fetch a fresh mix and save it, whatever the cache holds (the 2-hour refresh). */
const refresh = async () => {
  const items = await buildMix();
  if (items.length >= 10) await persist(items);
};

// Fill the database as soon as the server starts, then keep it fresh
setTimeout(() => refresh().catch((err) => console.warn('[memes]', err.message)), 5000).unref?.();
setInterval(() => refresh().catch((err) => console.warn('[memes]', err.message)), 2 * HOUR).unref?.();

module.exports = { trending, refresh };
