import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { Avatar, Icon, Skeleton, StateView, Tag, Tap, Text, color, font, radius, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import type { SquadMember } from '@/types/scene';
import { KIND_LABEL, km, since, useSquad } from './api';
import { useLinkUp } from './useLinkUp';
import { DEMO_SQUAD, SHOW_DEMO } from '@/features/demo/demo';

function OutCard({ m, index }: { m: SquadMember; index: number }) {
  const link = useLinkUp();
  const photo = useSignedUrl('profile-photos', m.photo);
  return (
    <Animated.View>
      <Tap onPress={() => link.openChat(m.user_id)} style={styles.out} accessibilityRole="button" accessibilityLabel={`${m.first_name} is at ${m.place_name}. Open chat`}>
        <View style={styles.outRow}>
          <Avatar size={56} uri={photo.data} initial={m.first_name} ring live />
          <View style={styles.flex}>
            <Text numberOfLines={1} variant="title">{m.first_name}</Text>
            <Text variant="secondary" tone="secondary" numberOfLines={1}>
              at <Text variant="secondaryMedium">{m.place_name}</Text>
            </Text>
            <View style={styles.metaRow}>
              {m.kind ? <Tag label={KIND_LABEL[m.kind] ?? m.kind} kind={m.kind} /> : null}
              <Text variant="caption" tone="tertiary">
                {[m.area, m.distance_m != null ? `${km(m.distance_m)} away` : null, m.min != null ? `${since(m.min)} ago` : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          {m.image ? (
            <View style={styles.thumb}>
              <Image source={{ uri: m.image }} style={styles.thumbImg} contentFit="cover" transition={200} />
              {m.crowd ? (
                <View style={styles.crowd}>
                  <Text style={styles.crowdText}>{m.crowd}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={styles.actions}>
          <View style={[styles.action, styles.actionLime]}>
            <Icon name="chat" size={14} color={color.accent.on} />
            <Text numberOfLines={1} style={styles.actionText} tone="onAccent">
              text {m.first_name}
            </Text>
          </View>
          <View style={styles.action}>
            <Icon name="zap" size={14} />
            <Text style={styles.actionText}>“pull up?”</Text>
          </View>
        </View>
      </Tap>
    </Animated.View>
  );
}

function ChillRow({ m }: { m: SquadMember }) {
  const link = useLinkUp();
  const photo = useSignedUrl('profile-photos', m.photo);
  return (
    <Tap onPress={() => link.openChat(m.user_id)} style={styles.chill} accessibilityRole="button" accessibilityLabel={`${m.first_name}. Open chat`}>
      <View style={styles.chillRow}>
        <Avatar size={44} uri={photo.data} initial={m.first_name} />
        <View style={styles.flex}>
          <Text numberOfLines={1} variant="bodyMedium">{m.first_name}</Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {m.place_name ? `last seen at ${m.place_name}${m.min != null ? ` · ${since(m.min)} ago` : ''}` : 'off the grid tonight'}
          </Text>
        </View>
        <Icon name="chat" size={20} color={color.text.secondary} />
      </View>
    </Tap>
  );
}

/** Your circle wherever they are tonight. Distance doesn't matter: if they're out, they show up. */
export function SquadView() {
  const squad = useSquad();

  if (squad.isPending) {
    return (
      <View style={styles.list}>
        {[0, 1].map((i) => (
          <Skeleton key={i} height={150} corner={radius.xl} />
        ))}
      </View>
    );
  }
  if (squad.isError) {
    return <StateView title="Squad radar's down." body="Pull to refresh and try again." actionLabel="Retry" onAction={() => squad.refetch()} />;
  }

  // No circle yet: show what it'll look like, marked as a preview
  const demo = SHOW_DEMO && !squad.data?.length;
  const members = demo ? DEMO_SQUAD : (squad.data ?? []);
  const out = members.filter((m) => m.live);
  const chill = members.filter((m) => !m.live);

  if (!out.length && !chill.length) {
    return <StateView icon="circle" title="No squad yet." body="Link up with people at a spot. Once they accept, you'll see where they're at, any distance." />;
  }

  return (
    <View style={styles.list}>
      <View style={styles.summary}>
        <Text variant="h2">
          {out.length} out rn <Text variant="h2" tone="tertiary">· {chill.length} chilling</Text>
        </Text>
        <Text variant="caption" tone="tertiary">
          {demo ? 'preview · your circle shows up here once people accept' : 'any distance, only your circle sees this'}
        </Text>
      </View>
      {out.map((m, i) => (
        <OutCard key={m.user_id} m={m} index={i} />
      ))}
      {chill.length ? (
        <View style={styles.chillWrap}>
          <Text variant="overline" tone="tertiary" style={styles.chillHead}>
            Chilling
          </Text>
          {chill.map((m) => (
            <ChillRow key={m.user_id} m={m} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
    gap: 2,
  },
  list: {
    gap: space.md,
  },
  summary: {
    gap: space.xs,
    marginBottom: space.xs,
  },
  out: {
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  outRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    paddingBottom: space.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.xs,
  },
  thumb: {
    width: 64,
    height: 80,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: color.bg.elevated,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  crowd: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  crowdText: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 14,
    color: color.media.text,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
  action: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  actionLime: {
    backgroundColor: color.accent.primary,
  },
  actionText: {
    fontFamily: font.sansBold,
    fontSize: 13,
    lineHeight: 17,
  },
  chillWrap: {
    marginTop: space.md,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
    paddingVertical: space.sm,
  },
  chillHead: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  chill: {},
  chillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
}));
