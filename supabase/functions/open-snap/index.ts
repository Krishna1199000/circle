// Opens a one-time snap (claude.md §11.2): marks it viewed and returns a 60-second signed URL.
// A snap can only be opened once; the media-cleanup job deletes the file shortly after.

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const { snap_id } = (await req.json()) as { snap_id?: string };
  if (!snap_id) return json({ error: 'invalid_snap' }, 400);

  const admin = adminClient();
  const { data: snap } = await admin
    .from('snaps')
    // '*' so this keeps working whether or not the filter column has been added yet
    .select('*')
    .eq('id', snap_id)
    .maybeSingle();
  if (!snap || Date.parse(snap.expires_at as string) < Date.now()) return json({ error: 'snap_gone' }, 410);

  // Atomically claim the single view
  const { data: claimed } = await admin
    .from('snap_recipients')
    .update({ viewed_at: new Date().toISOString() })
    .eq('snap_id', snap_id)
    .eq('recipient_id', user.id)
    .is('viewed_at', null)
    .select('snap_id')
    .maybeSingle();
  if (!claimed) return json({ error: 'snap_gone' }, 410);

  const { data: signed, error } = await admin.storage.from('snaps').createSignedUrl(snap.media_key as string, 60);
  if (error || !signed) return json({ error: 'snap_gone' }, 410);

  return json({ url: signed.signedUrl, media_type: snap.media_type, filter: (snap.filter as string | null | undefined) ?? null });
});
