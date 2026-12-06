import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Button, GlassIconButton, Icon, LoadingView, Screen, Spinner, StateView, Text, color, hairline, radius, screenPadding, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { conversationWith } from '@/features/profile/api';
import { dayLabel, timeLabel } from '@/features/explore/format';
import { EntryPricesCard, PersonLine, savesLabel } from './components';
import { LOOKING_FOR_LABEL, useCancelPlusOne, usePick, usePlusOne, useVolunteer, useWithdraw } from './api';

function Ping({ delay }: { delay: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1));
  }, [reduce, delay, p]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 0.4 + p.value }] }));
  return <Animated.View style={[styles.ping, style]} />;
}

/** One Plus One request: theirs (say "I'm in") or yours (pick from who's in). */
export function PlusOneDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const req = usePlusOne(id);
  const volunteer = useVolunteer();
  const withdraw = useWithdraw();
  const pick = usePick();
  const cancel = useCancelPlusOne();
  const lastStatus = useRef<string | null>(null);

  // Celebrate the moment a match lands
  useEffect(() => {
    const s = req.data ? `${req.data.status}:${req.data.my_status}` : null;
    if (s && lastStatus.current && s !== lastStatus.current && req.data?.status === 'matched') haptics.success();
    lastStatus.current = s;
  }, [req.data]);

  if (req.isPending) return <LoadingView />;
  if (req.isError || !req.data) {
    return (
      <Screen>
        <StateView title="This request has ended." body="The club night may be over, or they found their +1." actionLabel="Back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const r = req.data;
  const partner = r.is_mine ? r.matched_with : r.my_status === 'matched' ? r.host : null;
  const matched = r.status === 'matched' && !!partner;

  const message = async () => {
    if (!partner) return;
    const conv = await conversationWith(partner.id);
    if (conv) router.push({ pathname: '/chat/[id]', params: { id: conv } });
  };

  const footer = matched ? (
    <View style={styles.footerRow}>
      {r.pass_id ? (
        <Button title="Couple pass" icon={<Icon name="qr" size={16} color={color.text.inverse} />} onPress={() => router.push({ pathname: '/plans/[id]', params: { id: r.pass_id as string } })} style={styles.flex} />
      ) : null}
      <Button title="Message" variant="secondary" icon={<Icon name="chat" size={16} />} onPress={message} style={styles.flex} />
    </View>
  ) : r.is_mine ? (
    <Button
      title="Cancel request"
      variant="ghost"
      loading={cancel.isPending}
      onPress={() => cancel.mutate(r.id, { onSuccess: () => router.back(), onError: (e) => toast(friendlyError(e), 'danger') })}
    />
  ) : r.my_status === 'volunteered' ? (
    <View style={styles.waitingRow}>
      <Spinner size={18} />
      <Text variant="secondary" tone="secondary" style={styles.flex}>
        You’re in. Waiting for {r.host.name} to pick.
      </Text>
      <Button title="Withdraw" variant="ghost" size="md" onPress={() => withdraw.mutate(r.id)} />
    </View>
  ) : (
    <Button
      title="I’m in"
      variant="brand"
      loading={volunteer.isPending}
      onPress={() =>
        volunteer.mutate(r.id, {
          onSuccess: () => {
            haptics.light();
            toast(`${r.host.name} will see you’re in.`);
          },
          onError: (e) => toast(friendlyError(e), 'danger'),
        })
      }
    />
  );

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <Image source={{ uri: r.venue.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
          <LinearGradient colors={color.photoFade} locations={[0.25, 1]} style={StyleSheet.absoluteFill} />
          <SafeAreaView edges={['top']} style={styles.heroBar}>
            <GlassIconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
          </SafeAreaView>
          <View style={styles.heroText}>
            <View style={styles.ribbon}>
              <Text style={styles.ribbonText}>{matched ? 'IT’S A MATCH' : 'COUPLE ENTRY'}</Text>
            </View>
            <Text variant="display" numberOfLines={2}>
              {r.venue.name}
            </Text>
            <Text variant="secondaryMedium" tone="secondary">
              {dayLabel(r.starts_at)} · {timeLabel(r.starts_at)} · {r.venue.area}
            </Text>
          </View>
        </View>

        <Animated.View entering={FadeIn.duration(350)} style={styles.body}>
          {matched && partner ? (
            <View style={styles.match}>
              <Text variant="overline" tone="accent">
                You’re going together
              </Text>
              <PersonLine person={partner} size={56} />
              <Text variant="caption" tone="secondary">
                You’re connected now: photos and chat are open. Show the couple pass at the door together.
              </Text>
            </View>
          ) : !r.is_mine ? (
            <View style={styles.block}>
              <Text variant="overline" tone="tertiary">
                Looking for {LOOKING_FOR_LABEL[r.looking_for]}
              </Text>
              <PersonLine person={r.host} size={56} />
              {r.note ? (
                <Text variant="body" tone="secondary" style={styles.note}>
                  “{r.note}”
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.block}>
            <View style={styles.titleRow}>
              <Text variant="title" style={styles.flex}>
                At the door
              </Text>
              <Text variant="caption" tone="live">
                {savesLabel(r)}
              </Text>
            </View>
            <EntryPricesCard entry={r.venue.entry} />
          </View>

          {r.is_mine && r.status === 'open' ? (
            <View style={styles.block}>
              <View style={styles.titleRow}>
                <Text variant="title" style={styles.flex}>
                  Who’s in
                </Text>
                <Text variant="caption" tone="tertiary">
                  Looking for {LOOKING_FOR_LABEL[r.looking_for]}
                </Text>
              </View>
              {r.volunteers.length === 0 ? (
                <View style={styles.waiting}>
                  <View style={styles.radar}>
                    <Ping delay={0} />
                    <Ping delay={700} />
                    <Ping delay={1400} />
                    <View style={styles.core} />
                  </View>
                  <Text variant="secondary" tone="secondary" align="center">
                    Sent to people nearby heading out tonight. You’ll be notified as people say they’re in.
                  </Text>
                </View>
              ) : (
                r.volunteers.map((p, i) => (
                  <Animated.View key={p.id} entering={FadeInDown.delay(i * 60).duration(300)} style={styles.volunteer}>
                    <PersonLine
                      person={p}
                      right={
                        <Button
                          title="Pick"
                          variant="brand"
                          size="md"
                          loading={pick.isPending && pick.variables?.user_id === p.id}
                          onPress={() =>
                            pick.mutate(
                              { id: r.id, user_id: p.id },
                              {
                                onSuccess: () => {
                                  haptics.success();
                                  toast('It’s a match. Your couple pass is ready.');
                                },
                                onError: (e) => toast(friendlyError(e), 'danger'),
                              },
                            )
                          }
                        />
                      }
                    />
                  </Animated.View>
                ))
              )}
            </View>
          ) : null}

          <View style={styles.block}>
            <Text variant="title">How it works</Text>
            {[
              'Say you’re in. They see your first letter, age, badges and vibe.',
              'They pick one person. That connects you both and opens a chat.',
              'Meet at the entrance and show your couple pass. You each cover your own night.',
            ].map((t, i) => (
              <View key={t} style={styles.step}>
                <View style={styles.stepNum}>
                  <Text variant="caption">{i + 1}</Text>
                </View>
                <Text variant="secondary" tone="secondary" style={styles.flex}>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <View style={styles.footerInner}>{footer}</View>
      </SafeAreaView>
    </View>
  );
}

const RADAR = 120;

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    paddingBottom: space.huge * 2,
  },
  hero: {
    height: 340,
    justifyContent: 'flex-end',
    backgroundColor: color.bg.raised,
  },
  heroBar: {
    position: 'absolute',
    top: 0,
    left: space.lg,
  },
  heroText: {
    padding: screenPadding,
    gap: space.xs,
  },
  ribbon: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: color.accent.primary,
    marginBottom: space.xs,
  },
  ribbonText: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.6,
    color: color.accent.on,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
    gap: space.xxl,
  },
  block: {
    gap: space.md,
  },
  match: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.accent.line,
    backgroundColor: color.accent.soft,
  },
  note: {
    fontStyle: 'italic',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  waiting: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
  },
  radar: {
    width: RADAR,
    height: RADAR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ping: {
    position: 'absolute',
    width: RADAR,
    height: RADAR,
    borderRadius: RADAR / 2,
    borderWidth: 1,
    borderColor: color.accent.text,
  },
  core: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: color.accent.primary,
  },
  volunteer: {
    paddingVertical: space.sm,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.bg.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line.subtle,
  },
  footerInner: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
  },
  footerRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  waitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
}));
