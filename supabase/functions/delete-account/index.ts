// In-app account deletion (claude.md §14, required by the App Store).
// Removes every stored file the user owns, then the auth user; all rows cascade from there.

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

const BUCKETS = ['profile-photos', 'chat-media', 'badge-proofs', 'post-media', 'snaps', 'stories'];

async function listAll(
  admin: ReturnType<typeof adminClient>,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const paths: string[] = [];
  const { data } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  for (const entry of data ?? []) {
    const path = `${prefix}/${entry.name}`;
    // Folders come back without an id
    if (entry.id === null) paths.push(...(await listAll(admin, bucket, path)));
    else paths.push(path);
  }
  return paths;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const admin = adminClient();

  for (const bucket of BUCKETS) {
    const paths = await listAll(admin, bucket, user.id);
    for (let i = 0; i < paths.length; i += 100) {
      await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);

  return json({ deleted: true });
});
