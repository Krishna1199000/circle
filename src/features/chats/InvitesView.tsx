import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import {
  Avatar,
  Badge,
  Button,
  Chip,
  Icon,
  Sheet,
  Skeleton,
  StateView,
  Tag,
  Tap,
  Text,
  color,
  font,
  radius,
  space,
  toast,
  themedStyles,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { useSignedUrl } from '@/lib/media';
import { relativeTime } from '@/features/circle/time';
import { useCirclePeople } from '@/features/circle/api';
import { whenLabel } from '@/features/explore/format';
import { useExploreHome } from '@/features/explore/api';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useInvitePeople, useInvites, useRespondGuest } from '@/features/social/api';
import type { Guest, GuestStatus, HostedInvite } from '@/types/social';

const FILTERS: { value: GuestStatus; label: string }[] = [
  { value: 'requested', label: 'Requests' },
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'invited', label: 'Invited' },
];

function GuestRow({ g, partyId }: { g: Guest; partyId: string }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const respond = useRespondGuest();
  const photo = useSignedUrl('profile-photos', g.photo);
  const act = (approve: boolean) => {
    haptics.light();
    respond.mutate(
      { party_id: partyId, user_id: g.user_id, approve },
      { onSuccess: () => approve && toast(`${g.first_name ?? g.initial} is on the list ✅`) },
    );
  };
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.springify().damping(18)}
      exiting={FadeOut.duration(150)}
      layout={reduce ? undefined : LinearTransition.springify().damping(20)}
      style={styles.guest}
    >
      <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: g.user_id } })} style={styles.guestRow} accessibilityRole="button">
        <Avatar size={44} initial={g.first_name ?? g.initial} uri={photo.data} ring={g.connected} />
        <View style={styles.flex}>
          <Text variant="bodyMedium">
            {g.first_name ?? g.initial}
            {g.age ? <Text variant="bodyMedium" tone="secondary">{`, ${g.age}`}</Text> : null}
            <Text variant="caption" tone="accent">{`  ${g.compatibility}% vibe`}</Text>
          </Text>
          {g.note ? (
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              “{g.note}”
            </Text>
          ) : (
            <Text variant="caption" tone="tertiary">
              {g.connected ? 'your squad' : 'first letter till you approve'} · {relativeTime(g.at)}
            </Text>
          )}
        </View>
        {g.status !== 'requested' ? (
          <View style={styles.badges}>
            {g.badges.slice(0, 2).map((b) => (
              <Badge key={b.id} badge={b} size="mini" />
            ))}
          </View>
        ) : null}
      </Pressable>
      {g.status === 'requested' ? (
        <View style={styles.guestActions}>
          <Pressable onPress={() => act(false)} style={[styles.round, styles.no]} accessibilityRole="button" accessibilityLabel="Decline">
            <Icon name="close" size={18} color={color.text.secondary} />
          </Pressable>
          <Pressable onPress={() => act(true)} style={[styles.round, styles.yes]} accessibilityRole="button" accessibilityLabel="Approve">
            <Icon name="check" size={18} color={color.accent.on} />
          </Pressable>
        </View>
      ) : null}
    </Animated.View>
  );
}

function InviteSquadSheet({ partyId, visible, onClose, already }: { partyId: string; visible: boolean; onClose: () => void; already: string[] }) {
  const people = useCirclePeople();
  const invite = useInvitePeople();
  const [picked, setPicked] = useState<string[]>([]);
  const list = (people.data ?? []).filter((p) => !already.includes(p.user_id));
  return (
    <Sheet visible={visible} onClose={onClose} title="Invite your squad">
      <View style={styles.sheet}>
        {list.length ? (
          <View style={styles.pickWrap}>
            {list.map((p) => (
              <Chip
                key={p.user_id}
                kind="checkbox"
                label={p.first_name}
                selected={picked.includes(p.user_id)}
                onPress={() => setPicked((cur) => (cur.includes(p.user_id) ? cur.filter((x) => x !== p.user_id) : [...cur, p.user_id]))}
              />
            ))}
          </View>
        ) : (
          <Text variant="secondary" tone="secondary">
            Your whole squad is already on the list.
          </Text>
        )}
        <Button
          title={picked.length ? `Send ${picked.length} invite${picked.length > 1 ? 's' : ''}` : 'Pick people'}
          variant="brand"
          disabled={!picked.length}
          loading={invite.isPending}
          onPress={() =>
            invite.mutate(
              { party_id: partyId, user_ids: picked },
              {
                onSuccess: () => {
                  haptics.success();
                  toast('Invites sent. Watch the RSVPs roll in 👀');
                  setPicked([]);
                  onClose();
                },
              },
            )
          }
        />
      </View>
    </Sheet>
  );
}

function HostingCard({ h, index }: { h: HostedInvite; index: number }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [filter, setFilter] = useState<GuestStatus>(h.counts.requested ? 'requested' : 'going');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const guests = h.guests.filter((g) => g.status === filter);
  const fill = Math.min(1, h.party.going / Math.max(1, h.party.capacity));

  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(index * 80).springify().damping(18)} layout={reduce ? undefined : LinearTransition.springify().damping(20)} style={styles.card}>
      <Tap onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: h.party.id } })} accessibilityRole="button" accessibilityLabel={`Open invite ${h.party.title}`}>
        <View style={styles.hero}>
          <Image source={{ uri: h.party.image }} style={styles.heroImg} contentFit="cover" transition={250} />
          <View style={styles.heroScrim} />
          <View style={styles.heroTop}>
            <Tag label={h.kind === 'club' ? 'Club night' : 'House party'} kind={h.kind === 'club' ? 'club' : 'house_party'} icon={h.kind === 'club' ? 'music' : 'house'} style={styles.heroTag} />
            <Tag label="You're hosting" tint="accent" />
          </View>
          <View style={styles.heroText}>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {h.party.title}
            </Text>
            <Text style={styles.heroSub}>
              {whenLabel(h.party.starts_at)} · {h.party.place?.name ?? h.party.area}
            </Text>
          </View>
        </View>
      </Tap>

      <View style={styles.body}>
        <View style={styles.stats}>
          {(['going', 'maybe', 'requested', 'invited'] as GuestStatus[]).map((k) => (
            <View key={k} style={styles.stat}>
              <Text style={[styles.statNum, k === 'requested' && h.counts.requested ? { color: color.accent.text } : null]}>
                {k === 'going' ? h.party.going : h.counts[k]}
              </Text>
              <Text style={styles.statLabel} tone="tertiary">
                {k === 'requested' ? 'requests' : k}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.meter}>
          <View style={[styles.meterFill, { width: `${fill * 100}%` }]} />
        </View>
        <Text variant="caption" tone="tertiary">
          {h.party.going}/{h.party.capacity} spots filled{h.party.approval ? ' · you approve every guest' : ''}
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {FILTERS.map((f) => (
            <Chip key={f.value} size="sm" label={`${f.label}${h.counts[f.value] ? ` · ${h.counts[f.value]}` : ''}`} selected={filter === f.value} onPress={() => setFilter(f.value)} />
          ))}
        </ScrollView>

        {guests.length ? (
          guests.map((g) => <GuestRow key={g.user_id} g={g} partyId={h.party.id} />)
        ) : (
          <Text variant="secondary" tone="tertiary" style={styles.none}>
            {filter === 'requested' ? 'No requests rn. Share the invite to get some.' : 'Nobody here yet.'}
          </Text>
        )}

        <View style={styles.buttons}>
          <Button title="Invite squad" variant="primary" size="md" icon={<Icon name="addUser" size={16} color={color.accent.on} />} onPress={() => setInviteOpen(true)} style={styles.flex} />
          <Button title="Share" variant="secondary" size="md" icon={<Icon name="share" size={16} />} onPress={() => setShareOpen(true)} style={styles.flex} />
        </View>
      </View>

      <InviteSquadSheet partyId={h.party.id} visible={inviteOpen} onClose={() => setInviteOpen(false)} already={h.guests.map((g) => g.user_id)} />
      <ShareSheet payload={`party:${h.party.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} title="Send the invite" />
    </Animated.View>
  );
}

/** Invites you host (house parties, club nights) with the guest list, plus the ones you got. */
export function InvitesView() {
  const router = useRouter();
  const invites = useInvites();
  const home = useExploreHome();
  const invited = (home.data?.parties ?? []).filter((p) => !p.hosted_by_me);

  return (
    <View style={styles.list}>
      <View style={styles.create}>
        <Tap onPress={() => router.push('/host/party')} style={styles.createCard} accessibilityRole="button" accessibilityLabel="Host a house party">
          <View style={[styles.createIcon, { backgroundColor: color.sticker.pinkSoft }]}>
            <Icon name="house" size={22} color={color.sticker.pink} />
          </View>
          <Text variant="title">House party</Text>
          <Text variant="caption" tone="tertiary">
            your place, your list
          </Text>
        </Tap>
        <Tap onPress={() => router.push({ pathname: '/host/party', params: { kind: 'club' } })} style={styles.createCard} accessibilityRole="button" accessibilityLabel="Host a club night">
          <View style={[styles.createIcon, { backgroundColor: color.sticker.lilacSoft }]}>
            <Icon name="music" size={22} color={color.sticker.lilac} />
          </View>
          <Text variant="title">Club night</Text>
          <Text variant="caption" tone="tertiary">
            your guest list at a club
          </Text>
        </Tap>
      </View>

      {invites.isPending ? (
        <Skeleton height={420} corner={radius.xl} />
      ) : invites.isError ? (
        <StateView title="Couldn't load your invites." actionLabel="Retry" onAction={() => invites.refetch()} />
      ) : invites.data.hosting.length ? (
        <>
          <Text variant="overline" tone="tertiary" style={styles.section}>
            You're hosting
          </Text>
          {invites.data.hosting.map((h, i) => (
            <HostingCard key={h.party.id} h={h} index={i} />
          ))}
        </>
      ) : (
        <StateView icon="confetti" title="Host something iconic." body="Make an invite, approve who comes, and watch the list fill up." />
      )}

      {invited.length ? (
        <>
          <Text variant="overline" tone="tertiary" style={styles.section}>
            You're invited
          </Text>
          {invited.map((p) => (
            <Tap key={p.id} onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })} style={styles.invitedRow} accessibilityRole="button" accessibilityLabel={p.title}>
              <View style={styles.invitedInner}>
                <Image source={{ uri: p.image }} style={styles.invitedImg} contentFit="cover" />
                <View style={styles.flex}>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {p.title}
                  </Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {p.host.name} · {whenLabel(p.starts_at)}
                  </Text>
                </View>
                {p.my_status === 'going' ? <Tag label="Going" tint="mint" /> : p.my_status === 'requested' ? <Tag label="Requested" /> : <Tag label="RSVP" tint="accent" />}
              </View>
            </Tap>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  list: {
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  section: {
    marginTop: space.sm,
  },
  create: {
    flexDirection: 'row',
    gap: space.sm,
  },
  createCard: {
    flex: 1,
    padding: space.lg,
    gap: 4,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  createIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  card: {
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    overflow: 'hidden',
  },
  hero: {
    height: 170,
    backgroundColor: color.media.bg,
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.media.scrim,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: space.md,
  },
  heroTag: {
    backgroundColor: color.media.bg,
  },
  heroText: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.md,
  },
  heroTitle: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: color.media.text,
  },
  heroSub: {
    fontFamily: font.sansSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: color.media.muted,
  },
  body: {
    padding: space.lg,
    gap: space.md,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stat: {
    alignItems: 'center',
    flex: 1,
  },
  statNum: {
    fontFamily: font.black,
    fontSize: 24,
    lineHeight: 28,
    color: color.text.primary,
  },
  statLabel: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 14,
  },
  meter: {
    height: 6,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  filters: {
    gap: space.sm,
  },
  none: {
    paddingVertical: space.md,
  },
  guest: {
    gap: space.sm,
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
  },
  badges: {
    flexDirection: 'row',
    gap: 4,
  },
  guestActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.sm,
    marginTop: -space.xs,
  },
  round: {
    height: 36,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  no: {
    backgroundColor: color.fill.secondary,
  },
  yes: {
    backgroundColor: color.accent.primary,
    paddingHorizontal: space.xl,
  },
  buttons: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xs,
  },
  sheet: {
    gap: space.xl,
  },
  pickWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  invitedRow: {
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  invitedInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  invitedImg: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
  },
}));
