import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import {
  Avatar,
  Badge,
  Button,
  Icon,
  IconButton,
  LoadingView,
  OnMedia,
  StateView,
  Text,
  color,
  font,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { dayLabel, price, timeLabel } from '@/features/explore/format';
import { TicketPattern } from '@/features/explore/components';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useApplyCircleEvent, useCircleEvent, useSendSparks } from '@/features/social/api';
import type { CircleEvent, PersonCard } from '@/types/social';
import { statusTag } from './components';

function Sparks({ e }: { e: CircleEvent }) {
  const sparks = useSendSparks();
  const [picked, setPicked] = useState<string[]>(e.my_sparks);
  const [result, setResult] = useState<{ user_id: string; first_name: string }[] | null>(null);
  const sent = e.my_sparks.length > 0 || result !== null;

  const toggle = (p: PersonCard) => {
    if (sent) return;
    haptics.selection();
    setPicked((cur) => (cur.includes(p.user_id) ? cur.filter((x) => x !== p.user_id) : [...cur, p.user_id]));
  };

  return (
    <View style={styles.section}>
      <Text variant="h2">who did you click with? ✨</Text>
      <Text variant="secondary" tone="secondary">
        Pick anyone from the night. They never see who picked them, unless it's mutual. Mutual = instantly connected.
      </Text>
      <View style={styles.sparkGrid}>
        {e.attendees.map((p) => {
          const on = picked.includes(p.user_id);
          return (
            <Pressable key={p.user_id} onPress={() => toggle(p)} style={[styles.spark, on && styles.sparkOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${p.initial}, ${p.age}`}>
              <PersonAvatar size={52} initial={p.first_name ?? p.initial} photo={p.photo} />
              <Text variant="secondaryMedium">
                {p.first_name ?? p.initial}, {p.age}
              </Text>
              {on ? (
                <View style={styles.sparkCheck}>
                  <Icon name="check" size={12} color={color.accent.on} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {result ? (
        <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.match}>
          <Text style={styles.matchTitle} tone="onAccent">
            {result.length ? `${result.length} mutual spark${result.length > 1 ? 's' : ''} 🎉` : 'sparks sent 🤞'}
          </Text>
          <Text variant="secondary" tone="onAccent">
            {result.length ? `${result.map((r) => r.first_name).join(', ')} picked you too. You're connected, chats are open.` : "No mutuals yet. If they pick you later, you'll both get a ping."}
          </Text>
        </Animated.View>
      ) : (
        <Button
          title={sent ? 'Sparks sent' : picked.length ? `Send ${picked.length} spark${picked.length > 1 ? 's' : ''}` : 'Pick at least one'}
          variant="brand"
          disabled={sent || !picked.length}
          loading={sparks.isPending}
          onPress={() =>
            sparks.mutate(
              { id: e.id, user_ids: picked },
              {
                onSuccess: (r) => {
                  haptics.success();
                  setResult(r);
                },
              },
            )
          }
        />
      )}
    </View>
  );
}

/** One Circle Presents night: apply, get curated in, show your pass, then pick your sparks. */
export function CircleEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const q = useCircleEvent(id);
  const apply = useApplyCircleEvent();
  const [share, setShare] = useState(false);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <StateView title="This night isn't available." actionLabel="Back" onAction={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  const e = q.data;
  const filled = Math.min(1, e.applied / (e.capacity * 12));

  const footer =
    e.status === 'open' ? (
      <Button
        title={e.price ? `Apply · ${price(e.price)} if you're in` : 'Apply, it’s free'}
        variant="brand"
        loading={apply.isPending}
        onPress={() =>
          apply.mutate(id, {
            onSuccess: () => {
              haptics.success();
              toast('Applied. Circle is curating the list 👀');
            },
          })
        }
      />
    ) : e.status === 'applied' ? (
      <Button title="Curating the list…" variant="secondary" disabled onPress={() => undefined} />
    ) : e.status === 'waitlist' ? (
      <Button title="You're on the waitlist" variant="secondary" disabled onPress={() => undefined} />
    ) : e.status === 'confirmed' ? (
      <Button title="Send to your squad" variant="primary" icon={<Icon name="share" size={16} color={color.accent.on} />} onPress={() => setShare(true)} />
    ) : null;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={[styles.hero, { height: width * 1.1 }]}>
          <Image source={{ uri: e.image }} style={styles.fill} contentFit="cover" transition={300} />
          <LinearGradient colors={color.media.topFade} style={styles.topFade} />
          <LinearGradient colors={color.photoFade} locations={[0.35, 1]} style={styles.fill} />
          <SafeAreaView edges={['top']} style={styles.heroBar}>
            <OnMedia>
              <View style={styles.heroBarRow}>
                <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
                {statusTag(e)}
              </View>
            </OnMedia>
          </SafeAreaView>
          <View style={styles.heroText}>
            <Text style={styles.series}>{e.series}</Text>
            <Text variant="display">{e.title}</Text>
            <Text variant="secondary" tone="secondary">
              {e.tagline}
            </Text>
          </View>
        </View>

        <View style={styles.pad}>
          <View style={styles.facts}>
            {[
              { icon: 'calendar' as const, label: `${dayLabel(e.starts_at)} · ${timeLabel(e.starts_at)}` },
              { icon: 'pin' as const, label: e.venue ?? `${e.area} · exact spot unlocks once you're in` },
              { icon: 'ticket' as const, label: e.price ? price(e.price) : 'Free' },
              ...(e.dress ? [{ icon: 'sparkle' as const, label: `Dress code: ${e.dress}` }] : []),
            ].map((f) => (
              <View key={f.label} style={styles.fact}>
                <Icon name={f.icon} size={18} color={color.accent.text} />
                <Text variant="secondary" style={styles.flex}>
                  {f.label}
                </Text>
              </View>
            ))}
          </View>

          {e.status === 'confirmed' && e.pass_code ? (
            <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(14)} style={styles.pass}>
              <Text variant="overline" tone="onAccent">
                Your pass
              </Text>
              <View style={styles.qr}>
                <TicketPattern value={e.pass_code} size={150} />
              </View>
              <Text style={styles.passCode} tone="onAccent">
                {e.pass_code}
              </Text>
              <Text variant="caption" tone="onAccent" align="center">
                scan at the door to check in and earn “{e.badge}”
              </Text>
            </Animated.View>
          ) : null}

          {e.status === 'attended' && e.sparks_open ? <Sparks e={e} /> : null}

          <View style={styles.section}>
            <Text variant="h2">the list</Text>
            <View style={styles.ratio}>
              <View style={[styles.ratioPart, { flex: e.ratio.women, backgroundColor: color.sticker.pink }]} />
              <View style={[styles.ratioPart, { flex: e.ratio.men, backgroundColor: color.sticker.sky }]} />
            </View>
            <Text variant="caption" tone="tertiary">
              {e.capacity} spots · {e.ratio.women} girls, {e.ratio.men} guys · {e.applied} applied so far
            </Text>
            <View style={styles.meter}>
              <View style={[styles.meterFill, { width: `${filled * 100}%` }]} />
            </View>
            <Text variant="caption" tone="tertiary">
              {filled > 0.7 ? 'demand is wild, apply early' : 'still room, apply now'}
            </Text>
          </View>

          <View style={styles.section}>
            <Text variant="h2">how it works</Text>
            {e.how.map((h, i) => (
              <Animated.View key={h} entering={reduce ? undefined : FadeInDown.delay(i * 60)} style={styles.step}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText} tone="onAccent">
                    {i + 1}
                  </Text>
                </View>
                <Text variant="secondary" style={styles.flex}>
                  {h}
                </Text>
              </Animated.View>
            ))}
          </View>

          <View style={styles.section}>
            <Text variant="h2">the flex</Text>
            <View style={styles.badgeRow}>
              <Badge badge={{ id: 'ce-badge', name: e.badge, subtitle: 'Circle Original', icon_key: 'crown', status: e.status === 'attended' ? 'verified' : 'pending' }} />
              <Text variant="secondary" tone="secondary" style={styles.flex}>
                Everyone who checks in gets a Circle Original badge. It sits on your profile, and it's how people know you were there.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
      {footer ? (
        <Animated.View entering={FadeIn} style={styles.footer}>
          <SafeAreaView edges={['bottom']}>{footer}</SafeAreaView>
        </Animated.View>
      ) : null}
      <ShareSheet payload={`circle-event:${e.id}`} visible={share} onClose={() => setShare(false)} title="Tell your squad" />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  scroll: {
    paddingBottom: 140,
  },
  pad: {
    paddingHorizontal: screenPadding,
  },
  hero: {
    backgroundColor: color.media.bg,
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 140,
  },
  heroBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  heroBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
    paddingRight: screenPadding,
  },
  heroText: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    bottom: space.lg,
    gap: space.xs,
  },
  series: {
    fontFamily: font.display,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: color.accent.text,
  },
  facts: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    marginTop: space.md,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  pass: {
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xl,
    padding: space.xl,
    borderRadius: radius.xl,
    backgroundColor: color.accent.primary,
  },
  qr: {
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.media.text,
  },
  passCode: {
    fontFamily: font.black,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 1,
  },
  section: {
    marginTop: space.xxl,
    gap: space.md,
  },
  ratio: {
    flexDirection: 'row',
    height: 10,
    gap: 4,
  },
  ratioPart: {
    borderRadius: radius.full,
  },
  meter: {
    height: 6,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    backgroundColor: color.accent.primary,
    borderRadius: radius.full,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  stepNumText: {
    fontFamily: font.display,
    fontSize: 13,
    lineHeight: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  sparkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  spark: {
    width: '31.5%',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  sparkOn: {
    borderColor: color.accent.text,
    backgroundColor: color.accent.soft,
  },
  sparkCheck: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  match: {
    padding: space.lg,
    gap: space.xs,
    borderRadius: radius.xl,
    backgroundColor: color.accent.primary,
  },
  matchTitle: {
    fontFamily: font.black,
    fontSize: 22,
    lineHeight: 26,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    paddingBottom: space.sm,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
}));
