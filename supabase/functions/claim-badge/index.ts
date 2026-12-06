// Check-in → badge + highlight.
//   Inside the venue (its radius_m: club 60, bar 40, restaurant 35, cafe 25 m, allowing up to 20 m
//   of reported GPS error), GPS accuracy ±50 m or better, not a mocked location,
//   live in-app photo, not a reused image:
//     + today's venue code  → verified
//     no code              → pending (someone reviews the photo)
//   Too far / weak GPS / mocked / reused photo → rejected (nothing stored)
//
// Distance is recomputed here from the coordinates; the number the phone shows is never trusted.
// Note: phone GPS is usually ±5–20 m indoors, so the venue code is what makes check-ins instant.
// Not yet included: image labelling (e.g. Rekognition) and perceptual hashing; duplicates are an exact SHA-256 match.

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

interface CheckIn {
  venue_id?: string;
  proof_path?: string;
  captured_at?: string;
  lat?: number | null;
  lng?: number | null;
  accuracy_m?: number | null;
  is_mocked?: boolean;
  venue_code?: string;
}

interface Evidence {
  distance_m: number | null;
  radius_m: number;
  code_match: boolean;
  highlight: string;
}

/** GPS error we forgive on top of the venue's radius, and the worst accuracy we accept at all */
const GPS_SLACK_M = 20;
const MAX_ACCURACY_M = 50;
const LIVE_PHOTO_WINDOW_MS = 5 * 60 * 1000;

async function sha256(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const body = (await req.json()) as CheckIn;
  if (!body.venue_id || !body.proof_path || !body.captured_at || !body.proof_path.startsWith(`${user.id}/`)) {
    return json({ error: 'invalid_claim' }, 400);
  }

  const admin = adminClient();
  const reject = async (reason: string) => {
    await admin.storage.from('badge-proofs').remove([body.proof_path as string]);
    return json({ status: 'rejected', reason });
  };

  if (body.is_mocked) return reject('mocked_location');
  const accuracy = typeof body.accuracy_m === 'number' && body.accuracy_m > 0 ? body.accuracy_m : MAX_ACCURACY_M;
  if (accuracy > MAX_ACCURACY_M) return reject('weak_gps');
  if (typeof body.lat !== 'number' || typeof body.lng !== 'number') return reject('too_far');

  const captured = Date.parse(body.captured_at);
  if (!Number.isFinite(captured) || Math.abs(Date.now() - captured) > LIVE_PHOTO_WINDOW_MS) return reject('invalid_claim');

  const { data: evidence, error: evidenceError } = await admin.rpc('checkin_evidence', {
    p_venue: body.venue_id,
    p_lat: body.lat,
    p_lng: body.lng,
    p_code: body.venue_code ?? '',
  });
  if (evidenceError || !evidence) return reject('invalid_claim');
  const ev = evidence as Evidence;
  if (ev.distance_m === null || ev.distance_m > (ev.radius_m ?? 50) + Math.min(accuracy, GPS_SLACK_M)) return reject('too_far');

  // Duplicate check on the exact image
  const { data: file, error: downloadError } = await admin.storage.from('badge-proofs').download(body.proof_path);
  if (downloadError || !file) return json({ error: 'invalid_claim' }, 400);
  const hash = await sha256(await file.arrayBuffer());
  const { data: reused } = await admin.from('user_badges').select('id').eq('proof_hash', hash).limit(1);
  if (reused && reused.length > 0) return reject('duplicate_photo');

  const { count: visits } = await admin
    .from('checkins')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('venue_id', body.venue_id)
    .neq('status', 'rejected');

  const status = ev.code_match ? 'verified' : 'pending';
  const confidence = 0.6 + (ev.code_match ? 0.3 : 0) + (accuracy <= 15 ? 0.1 : 0);

  const { data: badge, error: grantError } = await admin.rpc('grant_badge', {
    p_user: user.id,
    p_venue: body.venue_id,
    p_event: null,
    p_status: status,
    p_confidence: Math.min(1, confidence),
    p_proof_path: body.proof_path,
    p_captured_at: body.captured_at,
    p_lat: body.lat,
    p_lng: body.lng,
    p_hash: hash,
    p_visits: (visits ?? 0) + 1,
  });
  if (grantError || !badge) return json({ error: grantError?.message ?? 'grant_failed' }, 500);

  const { error: recordError } = await admin.rpc('record_checkin', {
    p_user: user.id,
    p_venue: body.venue_id,
    p_badge: (badge as { id: string }).id,
    p_status: status,
    p_proof_path: body.proof_path,
    p_distance: Math.round(ev.distance_m * 100) / 100,
    p_code_match: ev.code_match,
  });
  if (recordError) return json({ error: recordError.message }, 500);

  if (status === 'verified') await admin.rpc('award_collections', { p_user: user.id });

  return json({ status, badge, highlight: ev.highlight });
});
