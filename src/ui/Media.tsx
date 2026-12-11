/**
 * Streaming-style media primitives (Netflix / Apple TV): an ambient backdrop that takes its colour
 * from the artwork, a paged billboard, rows of posters and landscape cards, a Top 10 row and
 * preview circles. Artwork leads; text sits on it or right under it.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { AccentFill, GlassFill, glow } from './Liquid';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Text as SvgText } from 'react-native-svg';
import { Text } from './Text';
import { Icon, type IconName } from './icons';
import { Button } from './Button';
import { usePressScale } from './motion';
import { color, font, hairline, isSolidGlass, motion, radius, screenPadding, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';
import { EasedGradient } from './EasedGradient';

// ─────────────────────────────────────────────────────────────
// Floating header: transparent over artwork, frosted once content scrolls under it
// ─────────────────────────────────────────────────────────────
export const HEADER_BAR = 56;

export function FloatingHeader({
  scrollY,
  title,
  right,
  threshold = 96,
}: {
  scrollY: SharedValue<number>;
  title: string;
  right?: React.ReactNode;
  threshold?: number;
}) {
  const insets = useSafeAreaInsets();
  const frosted = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, threshold], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View style={[styles.header, { paddingTop: insets.top }]} pointerEvents="box-none">
      <EasedGradient colors={color.topFade} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Animated.View style={[StyleSheet.absoluteFill, frosted]} pointerEvents="none">
        {isSolidGlass() ? null : <BlurView intensity={40} tint={color.blur} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, styles.glass]} />
      </Animated.View>
      <View style={styles.headerRow} pointerEvents="box-none">
        <Text variant="h1" accessibilityRole="header" numberOfLines={1} style={styles.flex}>
          {title}
        </Text>
        <View style={styles.headerRight}>{right}</View>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Ambient backdrop: the billboard's artwork, blurred, bleeding into the canvas
// ─────────────────────────────────────────────────────────────
export function AmbientBackdrop({ image, height = 640 }: { image: string | null | undefined; height?: number }) {
  return (
    <View style={[styles.ambient, { height }]} pointerEvents="none">
      {image ? <Image source={{ uri: image }} style={styles.ambientImage} contentFit="cover" blurRadius={48} transition={700} /> : null}
      <LinearGradient colors={[color.photoFade[0], color.photoFade[1], color.bg.base]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Pills (the "TV Shows · Movies · Categories" row)
// ─────────────────────────────────────────────────────────────
export function Pill({ label, onPress, selected, icon }: { label: string; onPress: () => void; selected?: boolean; icon?: IconName }) {
  const press = usePressScale(0.97);
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={() => {
          haptics.selection();
          onPress();
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={{ top: 6, bottom: 6 }}
        accessibilityRole="button"
        accessibilityState={{ selected: !!selected }}
        accessibilityLabel={label}
        style={[styles.pill, selected && styles.pillSelected]}
      >
        {selected ? <AccentFill corner={radius.full} /> : <GlassFill corner={radius.full} />}
        {icon ? <Icon name={icon} size={15} color={selected ? color.accent.on : color.text.primary} /> : null}
        <Text variant="secondaryMedium" tone={selected ? 'onAccent' : 'primary'}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function PillRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railFlat} contentContainerStyle={styles.pills}>
      {children}
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────
// Billboard: paged hero carousel, auto-advancing, autoplaying the active preview
// ─────────────────────────────────────────────────────────────
export interface BillboardItem {
  id: string;
  image: string;
  /** Muted looping preview for the active card */
  video?: string | null;
  eyebrow?: string;
  title: string;
  /** Netflix's "#2 in Mumbai tonight" line, with the red TOP 10 badge */
  rank?: string | null;
  tags: string[];
  primaryLabel: string;
  primaryIcon?: IconName;
  onPrimary: () => void;
  infoLabel?: string;
  onInfo: () => void;
}

function BillboardVideo({ source, playing }: { source: string; playing: boolean }) {
  const player = useVideoPlayer(source, (p) => {
    p.muted = true;
    p.loop = true;
  });
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [playing, player]);
  return <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />;
}

const DOT_SLOT = 16;

/**
 * Page dots: fixed slots and one pill that slides over them. Only a transform animates, so
 * nothing is laid out again and the other dots never move.
 */
function Dots({ count, index }: { count: number; index: number }) {
  const x = useSharedValue(index * DOT_SLOT);
  useEffect(() => {
    x.value = withSpring(index * DOT_SLOT, motion.spring);
  }, [index, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={styles.dots} accessible accessibilityLabel={`${index + 1} of ${count}`}>
      <View style={styles.dotRow}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={styles.dotSlot}>
            <View style={styles.dot} />
          </View>
        ))}
        <Animated.View style={[styles.dotPill, pill]} />
      </View>
    </View>
  );
}

export function Billboard({
  items,
  onIndexChange,
  autoAdvanceMs = 7000,
}: {
  items: BillboardItem[];
  onIndexChange?: (index: number) => void;
  autoAdvanceMs?: number;
}) {
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const cardW = Math.min(width - screenPadding * 2, 460);
  const gap = space.md;
  const snap = cardW + gap;
  const side = (width - cardW) / 2;
  const list = useRef<FlatList<BillboardItem>>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    onIndexChange?.(index);
  }, [index, onIndexChange]);

  // Apple TV-style auto-advance; pauses while the person is swiping, off with Reduce Motion
  useEffect(() => {
    if (reduce || paused || !focused || items.length < 2) return;
    const t = setTimeout(() => {
      const next = (index + 1) % items.length;
      list.current?.scrollToOffset({ offset: next * snap, animated: true });
      setIndex(next);
    }, autoAdvanceMs);
    return () => clearTimeout(t);
  }, [index, paused, focused, reduce, items.length, snap, autoAdvanceMs]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.x / snap)));
      setIndex((prev) => (prev === i ? prev : i));
    },
    [items.length, snap],
  );

  return (
    <View>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(i) => i.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={snap}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: side, gap }}
        getItemLayout={(_, i) => ({ length: snap, offset: snap * i, index: i })}
        onScroll={onScroll}
        scrollEventThrottle={32}
        onScrollBeginDrag={() => setPaused(true)}
        onMomentumScrollEnd={() => setPaused(false)}
        onTouchEnd={() => setPaused(false)}
        renderItem={({ item, index: i }) => (
          <BillboardCard item={item} width={cardW} active={i === index && focused} />
        )}
      />
      {items.length > 1 ? (
        <Dots count={items.length} index={index} />
      ) : null}
    </View>
  );
}

function BillboardCard({ item, width, active }: { item: BillboardItem; width: number; active: boolean }) {
  const press = usePressScale(0.985);
  return (
    <Animated.View style={[press.style, { width }]}>
      <Pressable
        onPress={item.onInfo}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.tags.join(', ')}`}
        style={[styles.billboard, { height: Math.round(width * 1.28) }]}
      >
        <Image source={{ uri: item.image }} style={styles.fill} contentFit="cover" transition={300} />
        {active && item.video ? <BillboardVideo source={item.video} playing={active} /> : null}
        <EasedGradient
          colors={color.photoFade}
          locations={[0.35, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.billboardBody}>
          {item.eyebrow ? (
            <Text variant="overline" tone="secondary" align="center">
              {item.eyebrow}
            </Text>
          ) : null}
          <Text variant="display" align="center" numberOfLines={2}>
            {item.title}
          </Text>
          {item.rank ? (
            <View style={styles.rankRow}>
              <Top10Badge />
              <Text variant="secondaryMedium">{item.rank}</Text>
            </View>
          ) : null}
          <View style={styles.tags}>
            {item.tags.map((t, i) => (
              <React.Fragment key={t}>
                {i > 0 ? <View style={styles.tagDot} /> : null}
                <Text variant="caption" tone="primary">
                  {t}
                </Text>
              </React.Fragment>
            ))}
          </View>
          <View style={styles.billboardActions}>
            <Button
              title={item.primaryLabel}
              size="md"
              icon={<Icon name={item.primaryIcon ?? 'play'} size={16} color={color.accent.on} filled />}
              onPress={item.onPrimary}
              style={styles.flex}
            />
            <Button
              title={item.infoLabel ?? 'Details'}
              variant="secondary"
              size="md"
              icon={<Icon name="info" size={16} />}
              onPress={item.onInfo}
              style={styles.flex}
            />
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** The little red "TOP 10" square. */
export function Top10Badge({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const small = size === 'sm';
  return (
    // A graphic mark, not reading text (so its tiny "TOP" is fine); read out as one item
    <View style={[styles.top10, small && styles.top10Small]} accessible accessibilityRole="image" accessibilityLabel="Top 10">
      <Text style={[styles.top10Top, small && styles.top10TopSmall]}>TOP</Text>
      <Text style={[styles.top10Num, small && styles.top10NumSmall]}>10</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Rows
// ─────────────────────────────────────────────────────────────
export function MediaRow({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <Text variant="h2" style={styles.flex} numberOfLines={1}>
          {title}
        </Text>
        {action && onAction ? (
          <Pressable onPress={onAction} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel={action} style={styles.rowAction}>
            <Text variant="caption" tone="secondary">
              {action}
            </Text>
            <Icon name="chevron" size={13} color={color.text.secondary} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railFlat} contentContainerStyle={styles.rowContent}>
        {children}
      </ScrollView>
    </View>
  );
}

function Pressed({ onPress, label, style, children }: { onPress: () => void; label: string; style?: object; children: React.ReactNode }) {
  const press = usePressScale(0.96);
  return (
    <Animated.View style={[press.style, style]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={label}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** 2:3 poster. Our artwork has no title treatment, so the title sits on a fade at the bottom. */
export function PosterCard({
  image,
  title,
  tag,
  top10,
  onPress,
  width = 116,
}: {
  image: string;
  title: string;
  tag?: string | null;
  top10?: boolean;
  onPress: () => void;
  width?: number;
}) {
  return (
    <Pressed onPress={onPress} label={title} style={{ width }}>
      <View style={[styles.poster, { width, height: Math.round(width * 1.5) }]}>
        <Image source={{ uri: image }} style={styles.fill} contentFit="cover" transition={250} />
        <EasedGradient colors={color.photoFade} locations={[0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        {top10 ? (
          <View style={styles.posterBadge}>
            <Top10Badge size="sm" />
          </View>
        ) : null}
        {tag ? (
          <View style={styles.ribbon}>
            <Text style={styles.ribbonText} numberOfLines={1}>
              {tag}
            </Text>
          </View>
        ) : null}
        <Text variant="secondaryMedium" numberOfLines={2} style={styles.posterTitle}>
          {title}
        </Text>
      </View>
    </Pressed>
  );
}

/** 16:9 card: artwork, then title and one line of meta underneath. */
export function LandscapeCard({
  image,
  title,
  meta,
  corner,
  live,
  onPress,
  width = 236,
}: {
  image: string;
  title: string;
  meta?: string;
  /** Small label on the artwork's bottom-right (duration, discount) */
  corner?: string | null;
  live?: boolean;
  onPress: () => void;
  width?: number;
}) {
  return (
    <Pressed onPress={onPress} label={title} style={{ width }}>
      <View style={[styles.landscape, { width, height: Math.round((width * 9) / 16) }]}>
        <Image source={{ uri: image }} style={styles.fill} contentFit="cover" transition={250} />
        {live ? (
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={[styles.ribbonText, styles.liveText]}>LIVE</Text>
          </View>
        ) : null}
        {corner ? (
          <View style={styles.corner}>
            <Text variant="caption">{corner}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="secondaryMedium" numberOfLines={1} style={styles.below}>
        {title}
      </Text>
      {meta ? (
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
    </Pressed>
  );
}

/** Netflix's Top 10: a huge outlined numeral tucked behind the poster. */
export function TopTenCard({ rank, image, title, onPress }: { rank: number; image: string; title: string; onPress: () => void }) {
  const posterW = 104;
  const posterH = Math.round(posterW * 1.5);
  const numW = rank >= 10 ? 112 : 72;
  return (
    <Pressed onPress={onPress} label={`Number ${rank}: ${title}`} style={{ width: numW + posterW - space.lg }}>
      <View style={[styles.topTen, { height: posterH }]}>
        <Svg width={numW} height={posterH} style={styles.topTenNum}>
          <SvgText
            x={numW}
            y={posterH - 4}
            textAnchor="end"
            fontFamily={font.display}
            fontSize={posterH * 0.9}
            letterSpacing={rank >= 10 ? -14 : 0}
            fill={color.bg.base}
            stroke={color.text.tertiary}
            strokeWidth={2.5}
          >
            {String(rank)}
          </SvgText>
        </Svg>
        <View style={[styles.poster, styles.topTenPoster, { width: posterW, height: posterH }]}>
          <Image source={{ uri: image }} style={styles.fill} contentFit="cover" transition={250} />
          <EasedGradient colors={color.photoFade} locations={[0.5, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Text variant="caption" numberOfLines={2} style={styles.posterTitle}>
            {title}
          </Text>
        </View>
      </View>
    </Pressed>
  );
}

/** Round preview (Netflix "Previews"); a gold ring means you haven't watched it yet. */
export function PreviewCircle({ image, label, onPress, seen }: { image: string; label: string; onPress: () => void; seen?: boolean }) {
  const size = 92;
  return (
    <Pressed onPress={onPress} label={`Preview: ${label}`} style={{ width: size }}>
      <View style={[styles.previewRing, { width: size, height: size, borderColor: seen ? color.line.strong : color.accent.primary }]}>
        <Image source={{ uri: image }} style={styles.previewImage} contentFit="cover" transition={250} />
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={2} align="center" style={styles.below}>
        {label}
      </Text>
    </Pressed>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  railFlat: {
    flexGrow: 0,
  },
  // Header
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  glass: {
    backgroundColor: color.glass,
  },
  headerRow: {
    height: HEADER_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: screenPadding,
    paddingRight: space.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Ambient
  ambient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  ambientImage: {
    position: 'absolute',
    top: -40,
    left: -40,
    right: -40,
    bottom: 0,
    opacity: 0.85,
  },
  // Pills
  pills: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 34,
    paddingHorizontal: space.md + 2,
    borderRadius: radius.full,
  },
  pillSelected: glow('soft'),
  // Billboard
  billboard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.onPhoto,
    justifyContent: 'flex-end',
  },
  billboardBody: {
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    gap: space.sm,
    alignItems: 'center',
  },
  tags: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
  },
  tagDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: color.text.secondary,
  },
  billboardActions: {
    flexDirection: 'row',
    gap: space.sm,
    alignSelf: 'stretch',
    marginTop: space.sm,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: space.md,
  },
  dotRow: {
    flexDirection: 'row',
  },
  dotSlot: {
    width: DOT_SLOT,
    height: 6,
    alignItems: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.line.strong,
  },
  dotPill: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: DOT_SLOT,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.text.primary,
  },
  // Rows
  row: {
    marginTop: space.xl + space.xs,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: screenPadding,
    marginBottom: space.md,
    gap: space.md,
  },
  rowAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  rowContent: {
    paddingHorizontal: screenPadding,
    gap: space.sm,
  },
  // Cards
  poster: {
    borderRadius: radius.xs,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    justifyContent: 'flex-end',
  },
  posterTitle: {
    paddingHorizontal: space.sm,
    paddingBottom: space.sm,
  },
  ribbon: {
    position: 'absolute',
    top: 0,
    left: 0,
    maxWidth: '100%',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderBottomRightRadius: radius.xs,
    backgroundColor: color.media.scrim,
  },
  ribbonText: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.6,
    color: color.media.text,
  },
  posterBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  top10: {
    width: 22,
    height: 26,
    borderRadius: 2,
    backgroundColor: color.media.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top10Small: {
    width: 18,
    height: 22,
    borderRadius: 0,
    borderBottomLeftRadius: 2,
  },
  top10Top: {
    fontFamily: font.sansBold,
    fontSize: 6,
    lineHeight: 7,
    letterSpacing: 0.4,
    color: color.text.primary,
  },
  top10TopSmall: {
    fontSize: 5,
    lineHeight: 6,
  },
  top10Num: {
    fontFamily: font.display,
    fontSize: 13,
    lineHeight: 14,
    letterSpacing: -0.5,
    color: color.text.primary,
  },
  top10NumSmall: {
    fontSize: 11,
    lineHeight: 12,
  },
  landscape: {
    borderRadius: radius.xs,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  below: {
    marginTop: space.sm,
  },
  corner: {
    position: 'absolute',
    right: space.xs + 2,
    bottom: space.xs + 2,
    paddingHorizontal: space.xs + 2,
    paddingVertical: 1,
    borderRadius: radius.xs,
    backgroundColor: color.fill.onPhoto,
  },
  liveTag: {
    position: 'absolute',
    left: space.xs + 2,
    top: space.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs + 2,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: color.media.scrim,
  },
  liveText: {
    color: color.media.text,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.state.live,
  },
  topTen: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  topTenNum: {
    marginRight: -space.lg,
  },
  topTenPoster: {
    zIndex: 1,
  },
  previewRing: {
    borderRadius: radius.full,
    borderWidth: 2,
    padding: 3,
  },
  previewImage: {
    flex: 1,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
  },
}));
