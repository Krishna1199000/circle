/**
 * Trending memes for the Memes feed, so there's always plenty to scroll alongside what people on Circle make.
 * Source: meme-api.com (free, no key), which serves image posts from Reddit. NSFW and spoiler posts are dropped,
 * and only direct image links are kept. Subreddits are mixed round-robin so desi memes and global ones alternate.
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

const trending = () =>
  cached('memes:trending:v1', 2 * HOUR, async () => {
    const lists = await Promise.all(SUBS.map(fromSub));
    const items = mix(lists);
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
      items: items.map((m) => ({ external_id: m.id, image: m.image, title: m.title, source: m.source, link: m.link, tag: m.tag })),
    }),
  });
  if (!res.ok) throw new Error(`sync ${res.status}: ${await res.text()}`);
}

/** Fetch a fresh mix and save it, whatever the cache holds (the 2-hour refresh). */
const refresh = async () => {
  const items = mix(await Promise.all(SUBS.map(fromSub)));
  if (items.length >= 10) await persist(items);
};

// Fill the database as soon as the server starts, then keep it fresh
setTimeout(() => refresh().catch((err) => console.warn('[memes]', err.message)), 5000).unref?.();
setInterval(() => refresh().catch((err) => console.warn('[memes]', err.message)), 2 * HOUR).unref?.();

module.exports = { trending, refresh };
