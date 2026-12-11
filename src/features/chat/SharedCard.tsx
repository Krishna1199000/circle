import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { Icon, Skeleton, Text, color, font, hairline, radius, space, themedStyles, MediaView } from '@/ui';
import { haptics } from '@/lib/haptics';
import { MemeView } from '@/features/memes/MemeView';
import { WebMemeImage } from '@/features/memes/MemePager';
import { useMeme } from '@/features/social/api';
import { GAMES } from '@/features/chat/icebreakers';
import { useEvent, useParty, useVenue } from '@/features/explore/api';
import { dayLabel, timeLabel } from '@/features/explore/format';
import { duration, useVlog } from '@/features/vlogs/api';

const WIDTH = 232;

function Card({
  href,
  image,
  overline,
  title,
  play,
  label,
}: {
  href: Href;
  image: string;
  overline: string;
  title: string;
  play?: string;
  label: string;
}) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(href)} accessibilityRole="button" accessibilityLabel={label} style={styles.card}>
      <View style={styles.image}>
        <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        {play ? (
          <MediaView style={styles.play}>
            <Icon name="play" size={12} filled />
            <Text variant="caption">{play}</Text>
          </MediaView>
        ) : null}
      </View>
      <View style={styles.meta}>
        <Text variant="overline" tone="tertiary" numberOfLines={1}>
          {overline}
        </Text>
        <Text variant="secondaryMedium" numberOfLines={2}>
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

function Unavailable({ what }: { what: string }) {
  return (
    <View style={[styles.card, styles.unavailable]}>
      <Text variant="caption" tone="tertiary">
        {what} unavailable
      </Text>
    </View>
  );
}

const Loading = () => <Skeleton width={WIDTH} height={WIDTH * 0.8} corner={radius.lg} />;

function VlogShare({ id }: { id: string }) {
  const q = useVlog(id);
  if (q.isPending) return <Loading />;
  if (!q.data) return <Unavailable what="Vlog" />;
  const v = q.data;
  return (
    <Card
      href={{ pathname: '/vlogs/watch/[id]', params: { id } }}
      image={v.thumbnail}
      overline={`Vlog · ${v.creator.username ? `@${v.creator.username}` : v.creator.name}`}
      title={v.title}
      play={duration(v.duration_s)}
      label={`Vlog: ${v.title}`}
    />
  );
}

function EventShare({ id }: { id: string }) {
  const q = useEvent(id);
  if (q.isPending) return <Loading />;
  if (!q.data) return <Unavailable what="Event" />;
  const e = q.data;
  return (
    <Card
      href={{ pathname: '/explore/event/[id]', params: { id } }}
      image={e.image}
      overline={`${dayLabel(e.starts_at)} · ${timeLabel(e.starts_at)}`}
      title={e.title}
      label={`Event: ${e.title}`}
    />
  );
}

function VenueShare({ id }: { id: string }) {
  const q = useVenue(id);
  if (q.isPending) return <Loading />;
  if (!q.data) return <Unavailable what="Place" />;
  const v = q.data;
  return (
    <Card href={{ pathname: '/explore/venue/[id]', params: { id } }} image={v.image} overline={v.area} title={v.name} label={`Place: ${v.name}`} />
  );
}

function PartyShare({ id }: { id: string }) {
  const q = useParty(id);
  if (q.isPending) return <Loading />;
  if (!q.data) return <Unavailable what="Party" />;
  const p = q.data;
  return (
    <Card
      href={{ pathname: '/explore/party/[id]', params: { id } }}
      image={p.image}
      overline={`House party · ${dayLabel(p.starts_at)}`}
      title={p.title}
      label={`House party: ${p.title}`}
    />
  );
}

/** Only pictures from the meme hosts the feed uses: a hand-made payload can't put any URL in someone's chat */
const WEB_MEME = /^https:\/\/(i\.redd\.it|preview\.redd\.it|i\.imgur\.com)\//;

/** A trending meme from the web, sent from the Memes tab ("meme:ext:<image url>") */
function WebMemeShare({ uri }: { uri: string }) {
  if (!WEB_MEME.test(uri)) return <Unavailable what="Meme" />;
  return (
    <View accessibilityLabel="A meme">
      <WebMemeImage uri={uri} width={WIDTH} maxHeight={WIDTH * 1.5} />
    </View>
  );
}

function MemeShare({ id }: { id: string }) {
  if (id.startsWith('ext:')) return <WebMemeShare uri={id.slice(4)} />;
  return <CircleMemeShare id={id} />;
}

function CircleMemeShare({ id }: { id: string }) {
  const router = useRouter();
  const q = useMeme(id);
  if (q.isPending) return <Loading />;
  if (!q.data) return <Unavailable what="Meme" />;
  return (
    <Pressable onPress={() => router.push({ pathname: '/memes/[id]', params: { id } })} accessibilityRole="button" accessibilityLabel={`Meme: ${q.data.external?.title ?? `${q.data.top} ${q.data.bottom}`}`}>
      {q.data.external ? (
        <WebMemeImage uri={q.data.image} width={WIDTH} maxHeight={WIDTH * 1.5} />
      ) : (
        <MemeView image={q.data.image} top={q.data.top} bottom={q.data.bottom} width={WIDTH} />
      )}
    </Pressable>
  );
}

/** This-or-that: a two-button question. Tapping answers in the chat. */
function ThisOrThatCard({ id, mine, onAnswer }: { id: string; mine: boolean; onAnswer?: (text: string) => void }) {
  const g = GAMES.find((x) => x.id === id);
  if (!g) return <Unavailable what="Game" />;
  const answer = (v: string) => {
    haptics.selection();
    onAnswer?.(`${v} 🙋`);
  };
  return (
    <View style={[styles.tot, mine && styles.totMine]}>
      <View style={styles.totHead}>
        <Icon name="shuffle" size={14} color={color.text.secondary} />
        <Text style={styles.totLabel} tone="secondary">
          this or that?
        </Text>
      </View>
      <View style={styles.totRow}>
        {[g.a, g.b].map((v, i) => (
          <Pressable key={v} onPress={() => answer(v)} disabled={!onAnswer} style={[styles.totOption, i === 0 ? styles.totA : styles.totB]} accessibilityRole="button" accessibilityLabel={v}>
            <Text variant="secondaryMedium" align="center">
              {v}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text variant="caption" tone="tertiary" align="center">
        {mine ? 'waiting for their pick…' : 'tap your pick'}
      </Text>
    </View>
  );
}

function Wave() {
  return (
    <View style={styles.wave} accessibilityLabel="A wave">
      <Icon name="wave" size={56} color={color.text.primary} />
    </View>
  );
}

/**
 * Something shared into a chat: "vlog:<id>", "event:<id>", "venue:<id>", "party:<id>", "meme:<id>",
 * plus icebreakers: "tot:<id>" (this or that) and "wave".
 */
export function SharedCard({ payload, mine = false, onAnswer }: { payload: string; mine?: boolean; onAnswer?: (text: string) => void }) {
  if (payload === 'wave') return <Wave />;
  const sep = payload.indexOf(':');
  const kind = sep > 0 ? payload.slice(0, sep) : '';
  const id = sep > 0 ? payload.slice(sep + 1) : '';
  switch (kind) {
    case 'vlog':
      return <VlogShare id={id} />;
    case 'event':
      return <EventShare id={id} />;
    case 'venue':
      return <VenueShare id={id} />;
    case 'party':
      return <PartyShare id={id} />;
    case 'meme':
      return <MemeShare id={id} />;
    case 'tot':
      return <ThisOrThatCard id={id} mine={mine} onAnswer={mine ? undefined : onAnswer} />;
    default:
      return <Unavailable what="Post" />;
  }
}

/** One-line preview for the chat list. */
export function sharePreview(payload: string | null | undefined) {
  if (payload === 'wave') return 'Waved';
  const kind = payload?.split(':')[0];
  switch (kind) {
    case 'vlog':
      return 'Shared a vlog';
    case 'event':
      return 'Shared an event';
    case 'party':
      return 'Shared a party';
    case 'meme':
      return 'Sent a meme';
    case 'tot':
      return 'This or that?';
    default:
      return 'Shared a place';
  }
}

const styles = themedStyles(() => ({
  card: {
    width: WIDTH,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.strong,
    backgroundColor: color.bg.raised,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 10,
    backgroundColor: color.bg.elevated,
  },
  play: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  meta: {
    padding: space.md,
    gap: space.xs,
  },
  unavailable: {
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tot: {
    width: 260,
    padding: space.md,
    gap: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1.5,
    borderColor: color.line.subtle,
  },
  totMine: {
    backgroundColor: color.bg.elevated,
  },
  totHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  totLabel: {
    fontFamily: font.display,
    fontSize: 12,
    lineHeight: 15,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  totRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  totOption: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.sm,
    borderRadius: radius.sm,
  },
  totA: {
    backgroundColor: color.sticker.pinkSoft,
  },
  totB: {
    backgroundColor: color.sticker.skySoft,
  },
  wave: {
    paddingHorizontal: space.sm,
  },
  waveEmoji: {
    fontSize: 56,
    lineHeight: 66,
  },
}));
