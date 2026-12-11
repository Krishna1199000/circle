/**
 * Builds server/artistCountries.json: the home country of every artist who could make the India top
 * artists list (the top 100 by monthly listeners on Spotify's India Top 200 right now), from Wikidata
 * and MusicBrainz together. Artists already in the file are kept. Takes a few minutes (MusicBrainz
 * allows one request a second). Run it now and then, and commit the result:
 *
 *   node server/seedArtistCountries.js
 *
 * The server uses this list first, so the India chart is right from the first request even when
 * Wikidata or MusicBrainz are slow or refuse a cloud server.
 */
process.env.ARTISTS_NO_REFRESH = '1';
const fs = require('fs');
const path = require('path');
const { seedTools } = require('./artists');

const FILE = path.join(__dirname, 'artistCountries.json');

(async () => {
  let seed = {};
  try {
    seed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    // first run
  }
  const artists = (await seedTools.indiaCandidates()).filter((a) => !seed[a.id]);
  console.log(`${artists.length} artists to look up`);
  const wd = await seedTools.wikidataCountries(artists.map((a) => a.id)).catch(() => new Map());
  for (const a of artists) {
    const codes = new Set(wd.get(a.id) ?? []);
    const mb = await seedTools.mbCountry(a.id, a.name).catch(() => null);
    if (mb) codes.add(mb);
    // Unknown stays out of the file, so the server keeps asking about them
    if (codes.size) seed[a.id] = [...codes].sort().join(',');
    console.log(`${a.name.padEnd(28)} ${seed[a.id] ?? '?'}`);
  }
  const sorted = Object.fromEntries(Object.entries(seed).sort(([x], [y]) => x.localeCompare(y)));
  fs.writeFileSync(FILE, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`saved ${Object.keys(sorted).length} artists to ${FILE}`);
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
