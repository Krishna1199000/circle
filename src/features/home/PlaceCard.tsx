import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Icon, Tag, Text, categoryTint, color, font, motion, radius, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import type { ScenePlace } from '@/types/scene';
import { KIND_LABEL, km } from './api';
import { PersonTile } from './PersonTile';

const KIND_ICON = {
  club: 'music',
  bar: 'drink',
  restaurant: 'dining',
  sports: 'sports',
  games: 'game',
  house_party: 'house',
  cafe: 'coffee',
} as const;

const PREVIEW = 6;
const COLS = 3;
const GAP = space.sm;

/** Little stack of first-letter discs: "who's here" at a glance. */
function Faces({ place }: { place: ScenePlace }) {
  const shown = place.people.slice(0, 4);
  return (
    <View style={styles.faces}>
      {shown.map((p, i) => (
        <View key={p.user_id} style={[styles.face, { marginLeft: i ? -10 : 0, zIndex: 10 - i }]}>
          <PersonAvatar size={28} initial={p.initial} photo={p.photo} />
        </View>
      ))}
      {place.here > shown.length ? (
        <View style={[styles.face, styles.more]}>
          <Text style={styles.moreText}>+{place.here - shown.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Girls / guys split, as a two-tone bar */
function Split({ place }: { place: ScenePlace }) {
  const total = Math.max(1, place.women + place.men);
  const firstIsWomen = place.first_gender !== 'man';
  const a = firstIsWomen ? { n: place.women, label: 'girls', c: color.sticker.pink } : { n: place.men, label: 'guys', c: color.sticker.sky };
  const b = firstIsWomen ? { n: place.men, label: 'guys', c: color.sticker.sky } : { n: place.women, label: 'girls', c: color.sticker.pink };
  return (
    <View style={styles.split}>
      <Text style={[styles.splitLabel, { color: a.c }]}>
        {a.n} {a.label}
      </Text>
      <View style={styles.splitBar}>
        <View style={{ flex: a.n / total, backgroundColor: a.c, borderRadius: radius.full }} />
        <View style={{ flex: b.n / total, backgroundColor: b.c, borderRadius: radius.full }} />
      </View>
      <Text style={[styles.splitLabel, { color: b.c }]}>
        {b.n} {b.label}
      </Text>
    </View>
  );
}

/** The ticket-stub edge between the place and its crowd: two notches and a perforation. */
function Perforation() {
  return (
    <View style={styles.perf}>
      <View style={[styles.notch, styles.notchLeft]} />
      <View style={styles.dashes}>
        {Array.from({ length: 22 }, (_, i) => (
          <View key={i} style={styles.dash} />
        ))}
      </View>
      <View style={[styles.notch, styles.notchRight]} />
    </View>
  );
}

export function PlaceCard({ place, index }: { place: ScenePlace; index: number }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [innerW, setInnerW] = useState(0);
  const turn = useSharedValue(0);
  const tint = categoryTint(place.kind);

  useEffect(() => {
    turn.value = reduce ? (open ? 1 : 0) : withSpring(open ? 1 : 0, motion.spring);
  }, [open, reduce, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));

  // onLayout reports the padded box; the grid lives inside the padding
  const tileW = innerW ? Math.floor((innerW - space.lg * 2 - GAP * (COLS - 1)) / COLS) : 0;
  const people = all ? place.people : place.people.slice(0, PREVIEW);
  const leadLabel = place.first_gender === 'woman' ? 'girls first' : place.first_gender === 'man' ? 'guys first' : 'best vibe first';

  const toggle = () => {
    haptics.selection();
    setOpen((o) => !o);
    if (open) setAll(false);
  };

  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(Math.min(index, 5) * 70).springify().damping(18)}
      layout={reduce ? undefined : LinearTransition.springify().damping(20).stiffness(170)}
      style={styles.card}
    >
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={`${place.name}, ${place.here} people here. ${open ? 'Hide' : 'Show'} who's here`}>
        <View style={styles.hero}>
          <Image source={{ uri: place.image }} style={styles.heroImg} contentFit="cover" transition={300} />
          <LinearGradient colors={color.media.fade} locations={[0.45, 1]} style={styles.heroFade} />
          <View style={styles.heroTop}>
            <Tag label={KIND_LABEL[place.kind] ?? place.kind} kind={place.kind} icon={KIND_ICON[place.kind]} style={styles.kindTag} />
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>{place.here} here rn</Text>
            </View>
          </View>
          <View style={styles.heroBottom}>
            <Text style={styles.distance}>{km(place.distance_m)}</Text>
            {place.open_until ? <Text style={styles.until}>open till {place.open_until}</Text> : null}
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <Text variant="h2" numberOfLines={1}>
                {place.name}
              </Text>
              <Text variant="secondary" tone="secondary" numberOfLines={1}>
                {place.area} · {place.vibe}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Faces place={place} />
            <View style={styles.verified}>
              <Icon name="verified" size={14} filled color={color.accent.text} />
              <Text style={styles.verifiedText} tone="accent">
                verified check-ins
              </Text>
            </View>
          </View>

          {place.squad_here ? (
            <View style={[styles.squadNote, { backgroundColor: tint.bg }]}>
              <Icon name="circle" size={14} color={tint.fg} />
              <Text style={[styles.squadText, { color: tint.fg }]}>
                {place.squad_here === 1 ? '1 of your squad is here' : `${place.squad_here} of your squad are here`}
              </Text>
            </View>
          ) : null}

          <View style={[styles.cta, open && styles.ctaOpen]}>
            <Text style={styles.ctaText} tone={open ? 'primary' : 'onAccent'}>
              {open ? 'close it' : "see who's here"}
            </Text>
            <Animated.View style={chevron}>
              <Icon name="down" size={16} color={open ? color.text.primary : color.accent.on} />
            </Animated.View>
          </View>
        </View>
      </Pressable>

      {open ? (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.drop}>
          <Perforation />
          <View style={styles.dropBody} onLayout={(e: LayoutChangeEvent) => setInnerW(e.nativeEvent.layout.width)}>
            <View style={styles.dropHead}>
              <Text variant="overline" tone="tertiary">
                {leadLabel}
              </Text>
              <Text variant="caption" tone="tertiary">
                names unlock when they accept
              </Text>
            </View>
            <Split place={place} />
            {tileW ? (
              <View style={styles.grid}>
                {people.map((p, i) => (
                  <Animated.View key={p.user_id} entering={reduce ? undefined : FadeInDown.delay(i * 45).springify().damping(16).stiffness(200)}>
                    <PersonTile person={p} width={tileW} />
                  </Animated.View>
                ))}
              </View>
            ) : null}
            {place.people.length > PREVIEW ? (
              <Pressable
                onPress={() => {
                  haptics.selection();
                  setAll((a) => !a);
                }}
                style={styles.showAll}
                accessibilityRole="button"
              >
                <Text variant="secondaryMedium">{all ? 'show less' : `show all ${place.people.length}`}</Text>
                <Icon name={all ? 'minus' : 'plus'} size={14} />
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const NOTCH = 18;

const styles = themedStyles(() => ({
  card: {
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    overflow: 'hidden',
  },
  flex: {
    flex: 1,
  },
  hero: {
    height: 176,
    backgroundColor: color.bg.elevated,
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: space.md,
  },
  kindTag: {
    backgroundColor: color.media.bg,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: color.accent.on,
  },
  liveText: {
    fontFamily: font.display,
    fontSize: 12,
    lineHeight: 14,
    color: color.accent.on,
  },
  heroBottom: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    bottom: space.md,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  distance: {
    fontFamily: font.black,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: -0.8,
    color: color.media.text,
  },
  until: {
    fontFamily: font.sansSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: color.media.muted,
  },
  body: {
    padding: space.lg,
    gap: space.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  face: {
    borderRadius: 16,
    borderWidth: 2,
    borderColor: color.bg.raised,
  },
  more: {
    marginLeft: -10,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  moreText: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 13,
    color: color.text.secondary,
  },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedText: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
  },
  squadNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
  },
  squadText: {
    fontFamily: font.sansBold,
    fontSize: 13,
    lineHeight: 17,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    height: 46,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  ctaOpen: {
    backgroundColor: color.fill.secondary,
  },
  ctaText: {
    fontFamily: font.sansBold,
    fontSize: 15,
    lineHeight: 20,
  },
  drop: {
    backgroundColor: color.bg.raised,
  },
  perf: {
    height: NOTCH,
    flexDirection: 'row',
    alignItems: 'center',
  },
  notch: {
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    backgroundColor: color.bg.base,
  },
  notchLeft: {
    marginLeft: -NOTCH / 2,
  },
  notchRight: {
    marginRight: -NOTCH / 2,
  },
  dashes: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
  },
  dash: {
    width: 6,
    height: 2,
    borderRadius: 1,
    backgroundColor: color.line.strong,
  },
  dropBody: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    gap: space.md,
  },
  dropHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  split: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  splitLabel: {
    fontFamily: font.display,
    fontSize: 12,
    lineHeight: 15,
  },
  splitBar: {
    flex: 1,
    height: 6,
    flexDirection: 'row',
    gap: 3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
  },
  showAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    height: 40,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.line.strong,
  },
}));
