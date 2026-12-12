import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import {
  Button,
  Chip,
  Header,
  Icon,
  Input,
  LoadingView,
  OnMedia,
  Segmented,
  Sheet,
  StateView,
  Tag,
  Tap,
  Text,
  color,
  font,
  hairline,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { relativeTime } from '@/features/circle/time';
import { dayLabel } from '@/features/explore/format';
import { PersonTile } from '@/features/home/PersonTile';
import { useCampus, useCreateGroup, useJoinGroup, useVerifyCampus } from '@/features/social/api';
import type { Campus, CampusGroup, Fest, GroupKind } from '@/types/social';
import { count } from '@/lib/plural';
import { OnboardingBackdrop } from '@/features/onboarding/OnboardingBackdrop';

const CAMPUS_WORDS = 'CAMPUS  ✦  FESTS  ✦  CLASS GROUPS  ✦  NO RANDOMS  ✦  ';
// Real campus photos (Unsplash, assets/campus/CREDITS.txt) for colleges and fests without a picture yet
export const CAMPUS_PHOTO = require('../../../assets/campus/grads.jpg');
export const FEST_PHOTO = require('../../../assets/campus/squad.jpg');
const orPhoto = (uri: string | null | undefined, fallback: number) => (uri ? { uri } : fallback);

type StickerTint = 'pink' | 'sky' | 'lilac' | 'mint' | 'orange';

/** A tilted, bright label, like a sticker on a laptop lid. */
function Sticker({ label, tint, tilt }: { label: string; tint: StickerTint; tilt: number }) {
  return (
    <View style={[styles.sticker, { backgroundColor: color.sticker[tint], transform: [{ rotate: `${tilt}deg` }] }]}>
      <Text style={styles.stickerText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const KIND: Record<GroupKind, { label: string; icon: 'campus' | 'music' | 'confetti' | 'users'; tint: 'sky' | 'lilac' | 'pink' | 'mint' }> = {
  official: { label: 'Official', icon: 'campus', tint: 'sky' },
  interest: { label: 'Club', icon: 'music', tint: 'lilac' },
  fest_squad: { label: 'Fest squad', icon: 'confetti', tint: 'pink' },
  class: { label: 'Class', icon: 'users', tint: 'mint' },
};

/** Not verified yet: pick your college, prove it with your college email */
function Verify({ campuses }: { campuses: Campus[] }) {
  const verify = useVerifyCampus();
  const [pick, setPick] = useState<Campus | null>(null);
  const [email, setEmail] = useState('');
  return (
    <View style={styles.verify}>
      <Text variant="secondary" tone="secondary">
        Only people with a real college email get in. No randoms, no fake accounts in your class group.
      </Text>
      {campuses.length ? (
        <Text variant="overline" tone="tertiary">
          Colleges already on Circle
        </Text>
      ) : null}
      <View style={styles.campusList}>
        {campuses.map((c) => (
          <Tap key={c.id} onPress={() => setPick(c)} style={[styles.campusPick, pick?.id === c.id && styles.campusPickOn]} accessibilityRole="radio" accessibilityState={{ checked: pick?.id === c.id }} accessibilityLabel={c.name}>
            <View style={styles.campusPickInner}>
              <Image source={orPhoto(c.image, CAMPUS_PHOTO)} style={styles.campusThumb} contentFit="cover" />
              <View style={styles.flex}>
                <Text numberOfLines={1} variant="bodyMedium">{c.name}</Text>
                <Text numberOfLines={1} variant="caption" tone="tertiary">
                  {c.area} · {c.on_circle.toLocaleString()} on Circle
                </Text>
              </View>
              {pick?.id === c.id ? <Icon name="checkCircle" size={22} filled color={color.accent.text} /> : null}
            </View>
          </Tap>
        ))}
      </View>
      <View style={styles.verifyForm}>
        <Input
          label="College email"
          value={email}
          onChangeText={setEmail}
          placeholder={pick ? `you@${pick.domain}` : 'you@yourcollege.edu.in'}
          keyboardType="email-address"
          autoCapitalize="none"
          hint={pick ? `must end in @${pick.domain}` : 'we find your college from the email domain'}
        />
        <Button
          title="Verify & join"
          variant="brand"
          loading={verify.isPending}
          disabled={!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())}
          onPress={() =>
            verify.mutate(
              { campus_id: pick?.id ?? null, email: email.trim() },
              {
                onSuccess: () => {
                  haptics.success();
                  toast(pick ? `Welcome to ${pick.short} on Circle` : 'You’re in. Welcome to your campus on Circle');
                },
                onError: (e) => toast(friendlyError(e, pick ? `Use your @${pick.domain} email.` : 'We don’t recognise that college email yet.'), 'danger'),
              },
            )
          }
        />
      </View>
    </View>
  );
}

function GroupRow({ g }: { g: CampusGroup }) {
  const router = useRouter();
  const join = useJoinGroup();
  const k = KIND[g.kind];
  const s = color.sticker;
  return (
    <Pressable onPress={() => router.push({ pathname: '/campus/group/[id]', params: { id: g.id } })} style={styles.group} accessibilityRole="button" accessibilityLabel={g.name}>
      {g.image ? (
        <Image source={{ uri: g.image }} style={styles.groupImg} contentFit="cover" />
      ) : (
        <View style={[styles.groupImg, styles.groupIcon, { backgroundColor: s[`${k.tint}Soft`] }]}>
          <Icon name={k.icon} size={24} color={s[k.tint]} />
        </View>
      )}
      <View style={styles.flex}>
        <View style={styles.groupTop}>
          <Text variant="title" numberOfLines={1} style={styles.flexShrink}>
            {g.name}
          </Text>
          <Tag label={k.label} tint={k.tint} />
        </View>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {g.joined && g.last_message ? `${g.last_message} · ${g.last_at ? relativeTime(g.last_at) : ''}` : `${count(g.members, 'member')} · ${g.about}`}
        </Text>
      </View>
      {!g.joined ? (
        <Button title="Join" variant="secondary" size="sm" onPress={() => join.mutate({ id: g.id, join: true }, { onSuccess: () => haptics.success() })} />
      ) : null}
    </Pressable>
  );
}

function FestCard({ f }: { f: Fest }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  return (
    <Tap onPress={() => router.push({ pathname: '/campus/fest/[id]', params: { id: f.id } })} style={[styles.fest, { height: (width - screenPadding * 2) * 0.62 }]} accessibilityRole="button" accessibilityLabel={f.name}>
      <Image source={orPhoto(f.image, FEST_PHOTO)} style={styles.fill} contentFit="cover" transition={300} />
      <View style={[styles.fill, styles.shade]} />
      <OnMedia>
        <View style={styles.festTop}>
          <Tag label={f.campus} tint="media" icon="campus" />
          {f.i_am_going ? <Tag label="You're going" tint="mint" icon="check" /> : <Tag label={dayLabel(f.starts_at)} tint="media" />}
        </View>
        <View style={styles.festBottom}>
          <Text numberOfLines={2} style={styles.festTitle}>{f.name}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {f.tagline} · {f.going.toLocaleString()} going{f.pro_night ? ` · pro-night: ${f.pro_night}` : ''}
          </Text>
        </View>
      </OnMedia>
    </Tap>
  );
}

function NewGroupSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateGroup();
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [kind, setKind] = useState<GroupKind>('interest');
  return (
    <Sheet visible={visible} onClose={onClose} title="New group">
      <View style={styles.sheet}>
        <Input label="Name" value={name} onChangeText={setName} placeholder="Sunday football, Div B, film club…" maxLength={40} />
        <View style={styles.chips}>
          {(['interest', 'class', 'fest_squad'] as GroupKind[]).map((k) => (
            <Chip key={k} label={KIND[k].label} selected={kind === k} onPress={() => setKind(k)} size="sm" />
          ))}
        </View>
        <Input label="What's it for" value={about} onChangeText={setAbout} placeholder="one line, keep it fun" maxLength={120} />
        <Button
          title="Create group"
          variant="brand"
          disabled={name.trim().length < 3}
          loading={create.isPending}
          onPress={() =>
            create.mutate(
              { name, kind, about },
              {
                onSuccess: (g) => {
                  haptics.success();
                  onClose();
                  setName('');
                  setAbout('');
                  router.push({ pathname: '/campus/group/[id]', params: { id: g.id } });
                },
              },
            )
          }
        />
      </View>
    </Sheet>
  );
}

type Seg = 'groups' | 'fests' | 'people';

/** Campus: your college crowd. Groups and group chats, fests, and people from your campus. */
export function CampusScreen() {
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const campus = useCampus();
  const [seg, setSeg] = useState<Seg>('groups');
  const [newOpen, setNewOpen] = useState(false);

  if (campus.isPending) return <LoadingView />;
  if (campus.isError || !campus.data) return <StateView title="Campus isn't loading." actionLabel="Retry" onAction={() => campus.refetch()} />;
  const d = campus.data;
  const tileW = (width - screenPadding * 2 - space.sm * 2) / 3;

  if (!d.me.verified || !d.me.campus) {
    return (
      <SafeAreaView style={styles.root}>
        <OnboardingBackdrop set="campus" words={CAMPUS_WORDS} />
        <StatusBar style={color.statusBar} />
        <ScrollView contentContainerStyle={styles.pad} showsVerticalScrollIndicator={false}>
          <Header back overline="Campus" title="Your college, on Circle." />
          <Verify campuses={d.campuses} />
          <Text variant="overline" tone="tertiary" style={styles.label}>
            Fests coming up
          </Text>
          <View style={styles.list}>
            {d.fests.map((f) => (
              <FestCard key={f.id} f={f} />
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const c = d.me.campus;
  return (
    <View style={styles.root}>
      <OnboardingBackdrop set="campus" words={CAMPUS_WORDS} />
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} stickyHeaderIndices={[2]}>
        <View style={styles.hero}>
          <Image source={orPhoto(c.image, CAMPUS_PHOTO)} style={styles.fill} contentFit="cover" />
          <View style={[styles.fill, styles.shade]} />
          <SafeAreaView edges={['top']}>
            <OnMedia>
              <Header back />
            </OnMedia>
          </SafeAreaView>
          <OnMedia>
            <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(16)} style={styles.heroText}>
              <Tag label="Verified student" icon="checkCircle" />
              <Text style={styles.heroTitle} numberOfLines={1} adjustsFontSizeToFit>
                {c.short}
              </Text>
              <Text variant="secondary" tone="secondary">
                {c.on_circle.toLocaleString()} students on Circle · {c.area}
              </Text>
            </Animated.View>
          </OnMedia>
        </View>

        <View style={styles.stickers}>
          <Sticker label={`${c.on_circle.toLocaleString()} on Circle`} tint="pink" tilt={-4} />
          <Sticker label={count(d.groups.length, 'group')} tint="sky" tilt={3} />
          <Sticker label={d.fests.length ? count(d.fests.length, 'fest') : 'fests soon'} tint="lilac" tilt={-2} />
        </View>

        <View style={styles.sticky}>
          <Segmented
            value={seg}
            onChange={setSeg}
            items={[
              { value: 'groups', label: 'Groups' },
              { value: 'fests', label: 'Fests' },
              { value: 'people', label: 'People' },
            ]}
          />
        </View>

        <View style={styles.pad}>
          {seg === 'groups' ? (
            <View style={styles.list}>
              <Tap onPress={() => setNewOpen(true)} style={styles.newGroup} accessibilityRole="button" accessibilityLabel="Create a group">
                <View style={styles.newGroupInner}>
                  <View style={styles.newIcon}>
                    <Icon name="plus" size={20} color={color.accent.primary} />
                  </View>
                  <View style={styles.flex}>
                    <Text variant="title" style={styles.onAccent}>
                      start a group
                    </Text>
                    <Text variant="caption" style={styles.onAccentSoft}>
                      class, club, sports team, fest squad
                    </Text>
                  </View>
                </View>
              </Tap>
              {d.groups.map((g) => (
                <GroupRow key={g.id} g={g} />
              ))}
            </View>
          ) : seg === 'fests' ? (
            <View style={styles.list}>
              {d.fests.map((f) => (
                <FestCard key={f.id} f={f} />
              ))}
            </View>
          ) : (
            <View style={styles.list}>
              <Text variant="caption" tone="tertiary">
                students from {c.short} · names unlock when you link up
              </Text>
              <View style={styles.people}>
                {d.people.map((p) => (
                  <PersonTile
                    key={p.user_id}
                    width={tileW}
                    person={{ ...p, gender: 'nonbinary', here_min: 0, request_state: null, incoming_request_id: null }}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      <NewGroupSheet visible={newOpen} onClose={() => setNewOpen(false)} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  stickers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: screenPadding,
    marginTop: -space.lg,
    marginBottom: space.sm,
  },
  sticker: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.full,
  },
  stickerText: {
    fontFamily: font.black,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.3,
    color: color.blur === 'dark' ? color.media.bg : color.media.text,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  shade: {
    backgroundColor: color.media.scrim,
  },
  pad: {
    paddingHorizontal: screenPadding,
  },
  scroll: {
    paddingBottom: space.huge,
  },
  label: {
    marginTop: space.xxl,
    marginBottom: space.md,
  },
  list: {
    gap: space.md,
  },
  verify: {
    gap: space.lg,
  },
  campusList: {
    gap: space.sm,
  },
  campusPick: {
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  campusPickOn: {
    borderColor: color.accent.text,
  },
  campusPickInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  campusThumb: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
  },
  verifyForm: {
    gap: space.md,
  },
  hero: {
    height: 320,
    backgroundColor: color.media.bg,
    paddingHorizontal: screenPadding,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
  },
  heroText: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    bottom: space.xl,
    gap: space.xs,
  },
  heroTitle: {
    fontFamily: font.black,
    fontSize: 48,
    lineHeight: 52,
    letterSpacing: -1.5,
    color: color.media.text,
  },
  sticky: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
    backgroundColor: color.glass,
  },
  newGroup: {
    borderRadius: radius.lg,
    backgroundColor: color.accent.primary,
    transform: [{ rotate: '-1deg' }],
  },
  newGroupInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  newIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.on,
  },
  onAccent: {
    color: color.accent.on,
  },
  onAccentSoft: {
    color: color.accent.on,
    opacity: 0.75,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.glass,
    borderWidth: hairline,
    borderColor: color.glassLine,
  },
  groupImg: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
  },
  groupIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  fest: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  festTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: space.md,
  },
  festBottom: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    gap: 2,
  },
  festTitle: {
    fontFamily: font.black,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: color.media.text,
  },
  people: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  sheet: {
    gap: space.lg,
  },
  chips: {
    flexDirection: 'row',
    gap: space.sm,
  },
}));
