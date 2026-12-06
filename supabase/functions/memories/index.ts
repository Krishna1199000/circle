// Memories: your private moments (check-in photos, snaps you sent, Circle camera shots), grouped
// into trips and weeks, each cut into a mini vlog. Media is private, so this function signs it.
//   { action: 'home' }                          → MemoriesHome
//   { action: 'detail', id }                    → Memory
//   { action: 'publish', id, title, clip_ids? } → vlog id (copies the shots into the public vlogs bucket)

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

interface Row {
  id: string;
  kind: 'checkin' | 'snap' | 'photo' | 'clip';
  bucket: 'memories' | 'badge-proofs';
  media_path: string;
  poster_path: string | null;
  duration_s: number | null;
  place: string;
  area: string | null;
  city: string | null;
  taken_at: string;
  verified: boolean;
}

interface Moment {
  id: string;
  kind: Row['kind'];
  image: string;
  video: string | null;
  duration_s: number | null;
  place: string;
  area: string | null;
  city: string;
  taken_at: string;
  verified: boolean;
  /** storage location, used when publishing */
  src: { bucket: string; path: string; poster: string | null };
}

const HOUR = 3600_000;
const PHOTO_S = 2.8;
const MAX_CLIPS = 14;
const SIGN_S = 3600;

const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'long' });

function group(moments: Moment[], home: string) {
  const asc = [...moments].sort((a, b) => (a.taken_at < b.taken_at ? -1 : 1));
  const groups: Moment[][] = [];
  for (const m of asc) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    const gapH = last ? (Date.parse(m.taken_at) - Date.parse(last.taken_at)) / HOUR : Infinity;
    if (g && last.city === m.city && gapH <= (m.city === home ? 96 : 36)) g.push(m);
    else groups.push([m]);
  }
  return groups.filter((g) => g.length >= 3);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = (await req.json()) as { action: 'home' | 'detail' | 'publish'; id?: string; title?: string; clip_ids?: string[] };
  const admin = adminClient();

  const [{ data: rows }, { data: profile }, { data: meta }, { data: settings }] = await Promise.all([
    admin.from('moments').select('*').eq('user_id', user.id).order('taken_at', { ascending: false }).limit(500),
    admin.from('profiles').select('city').eq('id', user.id).single(),
    admin.from('memory_meta').select('memory_id, title, vlog_id').eq('user_id', user.id),
    admin.rpc('get_settings_for', { uid: user.id }).then((r) => r, () => ({ data: null })),
  ]);
  const list = (rows ?? []) as Row[];
  const home = (profile?.city as string | null) ?? '';
  const titles = new Map((meta ?? []).map((m: { memory_id: string; title: string | null; vlog_id: string | null }) => [m.memory_id, m]));
  const auto = (settings as { auto_memories?: boolean } | null)?.auto_memories ?? true;

  // Sign everything in one call per bucket
  const signed = new Map<string, string>();
  for (const bucket of ['memories', 'badge-proofs']) {
    const paths = list
      .filter((r) => r.bucket === bucket)
      .flatMap((r) => [r.media_path, r.poster_path].filter(Boolean) as string[]);
    if (!paths.length) continue;
    const { data } = await admin.storage.from(bucket).createSignedUrls(paths, SIGN_S);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(`${bucket}/${s.path}`, s.signedUrl);
  }
  const url = (bucket: string, path: string | null) => (path ? signed.get(`${bucket}/${path}`) ?? '' : '');

  const moments: Moment[] = list.map((r) => {
    const media = url(r.bucket, r.media_path);
    const clip = r.kind === 'clip';
    return {
      id: r.id,
      kind: r.kind,
      image: clip ? url(r.bucket, r.poster_path) || media : media,
      video: clip ? media : null,
      duration_s: r.duration_s,
      place: r.place,
      area: r.area,
      city: r.city ?? home,
      taken_at: r.taken_at,
      verified: r.verified,
      src: { bucket: r.bucket, path: r.media_path, poster: r.poster_path },
    };
  });

  const memories = (auto ? group(moments, home) : []).map((g) => {
    const first = g[0];
    const last = g[g.length - 1];
    const id = `mem-${first.id}`;
    const days = Math.max(1, Math.round((Date.parse(last.taken_at) - Date.parse(first.taken_at)) / (24 * HOUR)) + 1);
    const places = [...new Set(g.map((m) => m.place))];
    const kind = first.city !== home ? 'trip' : days > 1 ? 'night' : 'day';
    const autoTitle = kind === 'trip' ? first.city : kind === 'night' ? `Your week in ${first.city}` : `${weekday(first.taken_at)} in ${first.city}`;
    const m = titles.get(id);
    return {
      id,
      kind,
      title: m?.title ?? autoTitle,
      subtitle: [days > 1 ? `${days} days` : null, `${places.length} place${places.length === 1 ? '' : 's'}`, `${g.length} moments`].filter(Boolean).join(' · '),
      city: first.city,
      cover: (g.find((x) => x.kind === 'checkin') ?? g[Math.floor(g.length / 2)]).image,
      starts_at: first.taken_at,
      ends_at: last.taken_at,
      places,
      moments: g,
      clips: g.slice(0, MAX_CLIPS).map((x) =>
        x.video
          ? { id: x.id, type: 'video', uri: x.video, poster: x.image, duration_s: Math.min(x.duration_s ?? 5, 6), caption: x.place }
          : { id: x.id, type: 'photo', uri: x.image, duration_s: PHOTO_S, caption: x.area ? `${x.place} · ${x.area}` : x.place },
      ),
      vlog_id: m?.vlog_id ?? null,
    };
  }).sort((a, b) => (a.ends_at < b.ends_at ? 1 : -1));

  if (body.action === 'home') {
    const by = new Map<string, { name: string; city: string; visits: number; last_at: string; cover: string; verified: boolean }>();
    for (const m of moments) {
      const key = `${m.place}|${m.city}`;
      const v = by.get(key);
      if (v) {
        v.visits += 1;
        v.verified ||= m.verified;
      } else by.set(key, { name: m.place, city: m.city, visits: 1, last_at: m.taken_at, cover: m.image, verified: m.verified });
    }
    const places = [...by.values()].sort((a, b) => b.visits - a.visits);
    const strip = (m: Moment) => ({ ...m, src: undefined });
    return json({
      memories: memories.map((x) => ({ ...x, moments: x.moments.map(strip) })),
      moments: moments.map(strip),
      places,
      counts: { moments: moments.length, places: places.length, cities: new Set(moments.map((m) => m.city)).size },
    });
  }

  const mem = memories.find((x) => x.id === body.id);
  if (!mem) return json({ error: 'not_found' }, 404);

  if (body.action === 'detail') return json({ ...mem, moments: mem.moments.map((m) => ({ ...m, src: undefined })) });

  if (body.action === 'publish') {
    if (mem.vlog_id) return json(mem.vlog_id);
    const keep = body.clip_ids ? new Set(body.clip_ids) : null;
    const chosen = mem.moments.slice(0, MAX_CLIPS).filter((m) => !keep || keep.has(m.id));
    if (chosen.length < 2) return json({ error: 'need_two_clips' }, 400);

    // Vlogs are public, so the chosen shots are copied out of private storage
    const clips = [];
    for (const [i, m] of chosen.entries()) {
      const ext = m.src.path.split('.').pop() ?? 'jpg';
      const dest = `${user.id}/m-${crypto.randomUUID()}.${ext}`;
      const { error } = await admin.storage.from(m.src.bucket).copy(m.src.path, dest, { destinationBucket: 'vlogs' });
      if (error) return json({ error: 'copy_failed' }, 500);
      let poster: string | null = null;
      if (m.src.poster) {
        poster = `${user.id}/m-${crypto.randomUUID()}.jpg`;
        await admin.storage.from(m.src.bucket).copy(m.src.poster, poster, { destinationBucket: 'vlogs' });
      }
      clips.push({
        id: `c${i}`,
        type: m.video ? 'video' : 'photo',
        uri: dest,
        poster,
        duration_s: m.video ? Math.min(m.duration_s ?? 5, 6) : PHOTO_S,
        caption: m.area ? `${m.place} · ${m.area}` : m.place,
      });
    }
    const first = clips[0];
    const { data: vlog, error } = await admin
      .from('vlogs')
      .insert({
        user_id: user.id,
        title: (body.title ?? mem.title).slice(0, 80),
        description: `${mem.subtitle}. Made from my Circle memories.`,
        category: mem.kind === 'trip' ? 'Travel' : 'Nightlife',
        video_path: null,
        thumbnail_path: first.poster ?? (first.type === 'photo' ? first.uri : null),
        duration_s: Math.round(clips.reduce((t, c) => t + c.duration_s, 0) + 3),
        montage: clips,
      })
      .select('id')
      .single();
    if (error || !vlog) return json({ error: error?.message ?? 'insert_failed' }, 500);
    await admin.from('memory_meta').upsert({ user_id: user.id, memory_id: mem.id, vlog_id: vlog.id });
    return json(vlog.id);
  }

  return json({ error: 'unknown_action' }, 400);
});
