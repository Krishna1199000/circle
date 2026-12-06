// Push notifications via Expo (claude.md §14). Called by database triggers, not by the app.
// Deploy with --no-verify-jwt; authenticated by the shared FUNCTIONS_SECRET header instead.
// Optional secret: EXPO_ACCESS_TOKEN (if you enable enhanced push security in Expo).

import { adminClient, isInternalCall, json } from '../_shared/clients.ts';

type Row = Record<string, unknown>;
interface Payload {
  table: string;
  type: 'INSERT' | 'UPDATE';
  record: Row;
  old_record: Row | null;
}
interface Notice {
  to: string[];
  title: string;
  body: string;
  url: string;
}

const admin = adminClient();

async function firstName(id: unknown): Promise<string> {
  const { data } = await admin.from('profiles').select('first_name').eq('id', id as string).maybeSingle();
  return (data?.first_name as string | undefined) ?? 'Someone';
}

async function buildNotice({ table, type, record, old_record }: Payload): Promise<Notice | null> {
  switch (table) {
    case 'messages': {
      const { data: conv } = await admin
        .from('conversations')
        .select('connections(user_a, user_b)')
        .eq('id', record.conversation_id as string)
        .single();
      const pair = conv?.connections as unknown as { user_a: string; user_b: string } | null;
      if (!pair) return null;
      const recipient = pair.user_a === record.sender_id ? pair.user_b : pair.user_a;
      const body =
        record.type === 'image' ? 'Sent a photo' : record.type === 'share' ? 'Shared a post' : String(record.body ?? '');
      return { to: [recipient], title: await firstName(record.sender_id), body, url: `/chat/${record.conversation_id}` };
    }

    case 'requests': {
      if (type === 'INSERT' && record.status === 'pending') {
        // Before connecting, only the initial is known — keep the notification anonymous
        return { to: [record.to_user as string], title: 'New request', body: 'Someone nearby would like to connect.', url: '/circle' };
      }
      if (type === 'UPDATE' && record.status === 'accepted' && old_record?.status !== 'accepted') {
        const name = await firstName(record.to_user);
        return {
          to: [record.from_user as string],
          title: 'Request accepted',
          body: `${name} accepted. Say hello.`,
          url: `/user/${record.to_user}`,
        };
      }
      return null; // declines stay silent
    }

    case 'app_notifications': {
      // Plus One requests and matches, artist bookings: the row already holds the wording
      return { to: [record.user_id as string], title: String(record.title), body: String(record.body), url: String(record.href) };
    }

    case 'snap_recipients': {
      const { data: snap } = await admin.from('snaps').select('sender_id').eq('id', record.snap_id as string).single();
      if (!snap) return null;
      if (type === 'INSERT') {
        return { to: [record.recipient_id as string], title: await firstName(snap.sender_id), body: 'Sent you a snap', url: '/circle' };
      }
      if (record.screenshot_at && !old_record?.screenshot_at) {
        const name = await firstName(record.recipient_id);
        return { to: [snap.sender_id as string], title: 'Screenshot', body: `${name} took a screenshot of your snap.`, url: '/circle' };
      }
      return null;
    }

    case 'user_badges': {
      if (record.status !== 'verified' || old_record?.status === 'verified') return null;
      const { data: badge } = await admin.from('badges').select('name').eq('id', record.badge_id as string).single();
      return { to: [record.user_id as string], title: 'Badge earned', body: String(badge?.name ?? 'New badge'), url: '/profile' };
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (!isInternalCall(req)) return json({ error: 'forbidden' }, 403);

  const notice = await buildNotice((await req.json()) as Payload);
  if (!notice) return json({ sent: 0 });

  const { data: tokens } = await admin.from('push_tokens').select('token').in('user_id', notice.to);
  const list = (tokens ?? []).map((t) => t.token as string);
  if (list.length === 0) return json({ sent: 0 });

  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(
      list.map((to) => ({ to, title: notice.title, body: notice.body, sound: 'default', data: { url: notice.url } })),
    ),
  });

  // Drop tokens for uninstalled apps
  if (res.ok) {
    const result = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    const dead = (result.data ?? [])
      .map((ticket, i) => (ticket.details?.error === 'DeviceNotRegistered' ? list[i] : null))
      .filter((t): t is string => t !== null);
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
  }

  return json({ sent: list.length });
});
