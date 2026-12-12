// Profile photos must be real: a photo that looks AI-generated is removed and the app asks for
// another. Uses Sightengine's AI-image detector (SIGHTENGINE_USER / SIGHTENGINE_SECRET).
// Without those keys, or if the detector can't be reached, the photo is let through: a hiccup at
// Sightengine must never stop someone finishing sign-up.

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

// 0–1 likelihood the image was made by an AI model. High on purpose: a real photo with heavy
// filters can score in the middle, and turning away real people is worse than missing a fake.
const REJECT_AT = 0.85;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const { path } = (await req.json().catch(() => ({}))) as { path?: string };
  // Only your own photos: profile-photos/<your id>/…
  if (!path || !path.startsWith(`${user.id}/`)) return json({ error: 'invalid_path' }, 400);

  const apiUser = Deno.env.get('SIGHTENGINE_USER');
  const apiSecret = Deno.env.get('SIGHTENGINE_SECRET');
  if (!apiUser || !apiSecret) return json({ checked: false, ai: null, rejected: false });

  const admin = adminClient();
  const { data: signed } = await admin.storage.from('profile-photos').createSignedUrl(path, 120);
  if (!signed) return json({ checked: false, ai: null, rejected: false });

  let ai: number | null = null;
  try {
    const qs = new URLSearchParams({ models: 'genai', api_user: apiUser, api_secret: apiSecret, url: signed.signedUrl });
    const res = await fetch(`https://api.sightengine.com/1.0/check.json?${qs}`);
    const body = (await res.json().catch(() => ({}))) as { status?: string; type?: { ai_generated?: number } };
    if (body.status === 'success' && typeof body.type?.ai_generated === 'number') ai = body.type.ai_generated;
  } catch {
    ai = null;
  }
  if (ai === null) return json({ checked: false, ai: null, rejected: false });

  if (ai >= REJECT_AT) {
    await admin.from('profile_photos').delete().eq('user_id', user.id).eq('storage_path', path);
    await admin.storage.from('profile-photos').remove([path]);
    return json({ checked: true, ai, rejected: true });
  }
  return json({ checked: true, ai, rejected: false });
});
