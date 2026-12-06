// Scheduled every 10 minutes by pg_cron (see migration 0005). Deploy with --no-verify-jwt.
// - Snaps: file deleted once every recipient has viewed it (after a 5-minute grace), or after 24 h unopened.
// - Stories: file and row deleted after 24 h.

import { adminClient, isInternalCall, json } from '../_shared/clients.ts';

const GRACE_MS = 5 * 60 * 1000;

Deno.serve(async (req) => {
  if (!isInternalCall(req)) return json({ error: 'forbidden' }, 403);
  const admin = adminClient();
  const now = Date.now();

  // ── Snaps ──
  const { data: snaps } = await admin
    .from('snaps')
    .select('id, media_key, expires_at, snap_recipients(viewed_at)')
    .limit(500);

  const doneSnaps = (snaps ?? []).filter((s) => {
    if (Date.parse(s.expires_at as string) < now) return true;
    const views = (s.snap_recipients as { viewed_at: string | null }[]) ?? [];
    if (views.length === 0 || views.some((v) => !v.viewed_at)) return false;
    const lastView = Math.max(...views.map((v) => Date.parse(v.viewed_at as string)));
    return now - lastView > GRACE_MS;
  });

  if (doneSnaps.length) {
    await admin.storage.from('snaps').remove(doneSnaps.map((s) => s.media_key as string));
    await admin.from('snaps').delete().in('id', doneSnaps.map((s) => s.id as string));
  }

  // ── Stories ──
  const { data: stories } = await admin
    .from('stories')
    .select('id, media_key')
    .lt('expires_at', new Date(now).toISOString())
    .limit(500);

  if (stories?.length) {
    await admin.storage.from('stories').remove(stories.map((s) => s.media_key as string));
    await admin.from('stories').delete().in('id', stories.map((s) => s.id as string));
  }

  return json({ snaps: doneSnaps.length, stories: stories?.length ?? 0 });
});
