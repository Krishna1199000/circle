/**
 * Loads Indian colleges and their email domains into `campuses`, from the public Hipo
 * university-domains list (github.com/Hipo/university-domains-list). Safe to re-run.
 *
 *   node --env-file=.env scripts/load-campuses.js
 */
const URL_LIST = 'https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json';
const SKIP = new Set(['of', 'and', 'the', 'for', '&', 'in', 'at']);

/** "Indian Institute of Technology Bombay" → "IITB"; "Delhi University (DU)" → "DU" */
function short(name) {
  const paren = /\(([A-Z][A-Za-z.\s-]{1,12})\)/.exec(name);
  if (paren) return paren[1].trim();
  const initials = name
    .replace(/[,.'’-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w.toLowerCase()))
    .map((w) => w[0].toUpperCase())
    .join('');
  return initials.length >= 2 && initials.length <= 8 ? initials : name.split(/\s+/).slice(0, 2).join(' ');
}

(async () => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env');

  const all = await (await fetch(URL_LIST)).json();
  const seen = new Set();
  const rows = [];
  for (const u of all) {
    if (u.alpha_two_code !== 'IN') continue;
    for (const domain of u.domains ?? []) {
      const d = domain.toLowerCase().replace(/^www\./, '');
      if (seen.has(d)) continue;
      seen.add(d);
      rows.push({ name: u.name, short: short(u.name), area: u['state-province'] ?? '', domain: d });
    }
  }

  for (let i = 0; i < rows.length; i += 500) {
    const res = await fetch(`${url}/rest/v1/campuses?on_conflict=domain`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
    if (!res.ok) throw new Error(`insert failed: ${res.status} ${await res.text()}`);
  }
  console.log(`loaded ${rows.length} college email domains (${new Set(rows.map((r) => r.name)).size} colleges)`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
