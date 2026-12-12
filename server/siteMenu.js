/**
 * Menu pictures from a venue's own website: free, no quota. Many restaurants and bars post their
 * menu as images or a PDF on their site. This reads the home page (and up to two pages it links to
 * as "menu"), and keeps images and PDFs that are clearly the menu. One polite visit per site every
 * two weeks; sites whose robots.txt says no are left alone, and delivery/listing apps are skipped.
 */
const { cached, HOUR } = require('./cache');

const TTL = 14 * 24 * HOUR;
const MAX_BYTES = 2_000_000;
const UA = 'Mozilla/5.0 (compatible; CircleMenuBot/1.0)';

// Not the venue's own site: listing and delivery apps, social pages, link-in-bio pages
const NOT_OWN_SITE = /(^|\.)(zomato|swiggy|instagram|facebook|fb|eazydiner|dineout|magicpin|tripadvisor|justdial|linktr|linktree|google|goo|wa|whatsapp|twitter|x|youtube|bit|tinyurl|zomato\.onelink)\.[a-z.]+$/i;
const IMAGE = /\.(jpe?g|png|webp)(\?|#|$)/i;
const PDF = /\.pdf(\?|#|$)/i;
const NOT_MENU_IMAGE = /logo|icon|favicon|sprite|avatar|badge|button|arrow|loader|placeholder|social|whatsapp|instagram|facebook|payment|award|banner|hero|slider|cover|background|bg[-_.]|thumb/i;

async function get(url, ms = 6000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html,*/*;q=0.5' } });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/html|text\/plain/i.test(type)) return null;
    const text = await res.text();
    return { html: text.slice(0, MAX_BYTES), url: res.url || url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** robots.txt: only "everyone, keep out of everything" (or of the menu path) stops us. */
async function allowed(origin, path) {
  const robots = await get(`${origin}/robots.txt`, 3000);
  if (!robots) return true;
  let applies = false;
  for (const raw of robots.html.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const [key, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    if (/^user-agent$/i.test(key)) applies = value === '*' || /circle/i.test(value);
    else if (applies && /^disallow$/i.test(key) && value && (value === '/' || path.startsWith(value))) return false;
  }
  return true;
}

const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : '';
};

const absolute = (href, base) => {
  try {
    const u = new URL(href.replace(/&amp;/g, '&'), base);
    return /^https?:$/.test(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
};

/** The largest picture in a srcset ("a.jpg 400w, b.jpg 1200w" → b.jpg). */
const largest = (srcset) =>
  srcset
    .split(',')
    .map((s) => s.trim().split(/\s+/))
    .filter((p) => p[0])
    .sort((a, b) => parseInt(b[1] ?? '0', 10) - parseInt(a[1] ?? '0', 10))[0]?.[0] ?? '';

const MENU_WORD = /menu|carte|drinks?[-_ ]?list|bar[-_ ]?list|beverages?|cocktails?[-_ ]?list|wine[-_ ]?list/i;
/** Just the file name, without folders or the site's name ("…/images/menu/banner.jpg" → "banner.jpg"). */
const fileName = (url) => decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
/** The path without the host: "foodmatters.in" must not count as saying "food". */
const pathOf = (url) => decodeURIComponent(new URL(url).pathname);

/**
 * Images and PDFs on one page that are the menu, and pages it links to as the menu. Strict on
 * purpose: a press photo or a banner shown as "the menu" is worse than showing nothing, so an
 * image must say "menu" in its own file name or caption, and a PDF in its path or link text.
 */
function scan(html, base) {
  const photos = [];
  const pdfs = [];
  const pages = [];
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = attr(tag, 'data-src') || attr(tag, 'data-lazy-src') || largest(attr(tag, 'srcset') || attr(tag, 'data-srcset')) || attr(tag, 'src');
    const url = src && absolute(src, base);
    if (!url || /^data:/.test(src) || !IMAGE.test(url)) continue;
    const own = `${fileName(url)} ${attr(tag, 'alt')} ${attr(tag, 'title')}`;
    if (NOT_MENU_IMAGE.test(own)) continue;
    const width = parseInt(attr(tag, 'width') || '0', 10);
    if (width && width < 300) continue;
    if (MENU_WORD.test(own)) photos.push(url);
  }
  for (const m of html.matchAll(/<a\b[^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const href = attr(m[0], 'href');
    const url = href && absolute(href, base);
    if (!url) continue;
    const text = `${m[1].replace(/<[^>]+>/g, ' ')} ${attr(m[0], 'title')} ${attr(m[0], 'aria-label')}`;
    if (PDF.test(url)) {
      if (MENU_WORD.test(`${pathOf(url)} ${text}`) && !/form|policy|terms|privacy|brochure|career|press/i.test(pathOf(url))) pdfs.push(url);
    } else if (IMAGE.test(url)) {
      if (MENU_WORD.test(`${fileName(url)} ${text}`) && !NOT_MENU_IMAGE.test(fileName(url))) photos.push(url);
    } else if (MENU_WORD.test(`${pathOf(url)} ${text}`) && new URL(url).host === new URL(base).host) {
      pages.push(url);
    }
  }
  return { photos, pdfs, pages };
}

/** { photos, pdfs } from the venue's own site; empty when it has none, or no site. */
function fromWebsite(website) {
  let home;
  try {
    home = new URL(website);
  } catch {
    return Promise.resolve({ photos: [], pdfs: [] });
  }
  if (!/^https?:$/.test(home.protocol) || NOT_OWN_SITE.test(home.hostname)) return Promise.resolve({ photos: [], pdfs: [] });
  return cached(`site:menu:v2:${home.origin}${home.pathname}`, TTL, async () => {
    if (!(await allowed(home.origin, home.pathname))) return { photos: [], pdfs: [] };
    const first = await get(home.toString());
    if (!first) return { photos: [], pdfs: [] };
    const found = scan(first.html, first.url);
    const photos = [...found.photos];
    const pdfs = [...found.pdfs];
    for (const page of [...new Set(found.pages)].slice(0, 2)) {
      if (!(await allowed(home.origin, new URL(page).pathname))) continue;
      const next = await get(page);
      if (!next) continue;
      const more = scan(next.html, next.url);
      photos.push(...more.photos);
      pdfs.push(...more.pdfs);
    }
    return { photos: [...new Set(photos)].slice(0, 12), pdfs: [...new Set(pdfs)].slice(0, 3) };
  });
}

module.exports = { fromWebsite, scan };
