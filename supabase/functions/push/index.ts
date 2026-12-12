// Push notifications via Expo (claude.md §14). Called by database triggers, not by the app.
// Deploy with --no-verify-jwt; authenticated by the shared FUNCTIONS_SECRET header instead.
// Optional secret: EXPO_ACCESS_TOKEN (if you enable enhanced push security in Expo).
// Web push secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (scripts/vapid-keys.mjs makes a pair).

import { adminClient, isInternalCall, json } from '../_shared/clients.ts';
import { sendWebPush, type WebPushSubscription } from '../_shared/webpush.ts';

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

  const { data: tokens } = await admin.from('push_tokens').select('token, platform').in('user_id', notice.to);
  const rows = (tokens ?? []) as { token: string; platform: string | null }[];
  const phones = rows.filter((t) => t.platform !== 'web').map((t) => t.token);
  const browsers = rows.filter((t) => t.platform === 'web').map((t) => t.token);
  if (rows.length === 0) return json({ sent: 0 });

  const dead: string[] = [];
  await Promise.all([sendToPhones(notice, phones, dead), sendToBrowsers(notice, browsers, dead)]);
  if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

  return json({ sent: rows.length - dead.length });
});

/** Android and iPhone apps, through Expo (FCM / APNs underneath). */
async function sendToPhones(notice: Notice, list: string[], dead: string[]) {
  if (!list.length) return;
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  // Expo takes up to 100 messages a request
  for (let i = 0; i < list.length; i += 100) {
    const batch = list.slice(i, i + 100);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(
        batch.map((to) => ({
          to,
          title: notice.title,
          body: notice.body,
          sound: 'default',
          // Heads-up banner on Android (the app creates this channel at high importance)
          channelId: 'circle',
          priority: 'high',
          data: { url: notice.url },
        })),
      ),
    });
    // Drop tokens for uninstalled apps
    if (res.ok) {
      const result = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
      (result.data ?? []).forEach((ticket, k) => {
        if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[k]);
      });
    }
  }
}

/** The web app: Chrome/Edge/Firefox, and Safari on an iPhone once Circle is on the home screen. */
async function sendToBrowsers(notice: Notice, list: string[], dead: string[]) {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!list.length || !publicKey || !privateKey) return;
  const vapid = { publicKey, privateKey, subject: Deno.env.get('VAPID_SUBJECT') ?? 'mailto:support@circle.app' };
  await Promise.all(
    list.map(async (token) => {
      let sub: WebPushSubscription;
      try {
        sub = JSON.parse(token) as WebPushSubscription;
      } catch {
        dead.push(token);
        return;
      }
      const result = await sendWebPush(sub, { title: notice.title, body: notice.body, url: notice.url }, vapid);
      if (result === 'gone') dead.push(token);
    }),
  );
}
