// In-app account deletion (claude.md §14, required by the App Store), the Instagram way.
//
// The person's data goes: their profile is blanked to "Circle user", everything they owned is
// deleted (retire_account), and so are their files. What stays is other people's history with
// them: chats keep their messages, shown from "Circle user", and their profile reads
// "User not found". The login is banned and the email freed, so they can sign up fresh later.
// Chat photos (chat-media) stay because they're part of someone else's chat.

import { adminClient, callerFrom, corsHeaders, json } from '../_shared/clients.ts';

const BUCKETS = ['profile-photos', 'badge-proofs', 'post-media', 'snaps', 'stories', 'vlogs', 'memories', 'meme-media', 'menu-photos', 'artist-media', 'party-media'];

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

  // Rows first: if this fails nothing is half-deleted from the user's point of view
  const retired = await admin.rpc('retire_account', { target: user.id });
  if (retired.error) return json({ error: retired.error.message }, 500);

  for (const bucket of BUCKETS) {
    const paths = await listAll(admin, bucket, user.id).catch(() => [] as string[]);
    for (let i = 0; i < paths.length; i += 100) {
      await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
    }
  }

  // Keep the auth row (messages point at it) but lock it for good and free the email
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    email: `deleted+${user.id}@deleted.circle.invalid`,
    email_confirm: true,
    password: crypto.randomUUID() + crypto.randomUUID(),
    ban_duration: '876000h',
    user_metadata: {},
  });
  if (error) return json({ error: error.message }, 500);

  return json({ deleted: true });
});
