import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { FEST_PHOTO } from './CampusScreen';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { Avatar, Badge, Button, Icon, IconButton, LoadingView, OnMedia, StateView, Tag, Text, color, font, radius, screenPadding, space, toast, themedStyles, EasedGradient } from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { dayLabel, price } from '@/features/explore/format';
import { useFest, useFestPass, useFestSquad } from '@/features/social/api';

/** A college fest: lineup, passes, who's going, squads, and the pro-night +1. */
export function FestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const q = useFest(id);
  const getPass = useFestPass();
  const squad = useFestSquad();
  const [pass, setPass] = useState<string | null>(null);

  if (q.isPending) return <LoadingView />;
  if (!q.data) return <StateView title="This fest isn't available." actionLabel="Back" onAction={() => router.back()} />;
  const f = q.data;
  const chosen = pass ?? f.my_pass ?? f.passes[0]?.id ?? null;
  const days = Math.max(0, Math.round((Date.parse(f.starts_at) - Date.now()) / 86_400_000));

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={[styles.hero, { height: width }]}>
          <Image source={f.image ? { uri: f.image } : FEST_PHOTO} style={styles.fill} contentFit="cover" transition={300} />
          <EasedGradient colors={color.media.topFade} style={styles.topFade} />
          <EasedGradient colors={color.photoFade} locations={[0.4, 1]} style={styles.fill} />
          <SafeAreaView edges={['top']} style={styles.bar}>
            <OnMedia>
              <View style={styles.barRow}>
                <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
                <Tag label={`${days} days to go`} tint="media" icon="hourglass" />
              </View>
            </OnMedia>
          </SafeAreaView>
          <View style={styles.heroText}>
            <Text variant="overline" tone="secondary">
              {f.campus}
            </Text>
            <Text style={styles.title}>{f.name}</Text>
            <Text variant="secondary" tone="secondary">
              {f.tagline} · {dayLabel(f.starts_at)} – {dayLabel(f.ends_at)}
            </Text>
          </View>
        </View>

        <View style={styles.pad}>
          <View style={styles.going}>
            <View style={styles.faces}>
              {f.faces.slice(0, 5).map((p, i) => (
                <View key={p.user_id} style={[styles.face, { marginLeft: i ? -12 : 0 }]}>
                  <PersonAvatar size={34} initial={p.first_name ?? p.initial} photo={p.photo} />
                </View>
              ))}
            </View>
            <Text variant="secondary" style={styles.flex}>
              <Text variant="secondaryMedium">{f.going.toLocaleString()} going</Text>
              <Text variant="secondary" tone="tertiary">{` · ${f.squads} squads formed`}</Text>
            </Text>
          </View>

          <Text variant="h2" style={styles.h}>
            lineup
          </Text>
          {f.lineup.map((l, i) => (
            <View key={l.name} style={styles.lineup}>
              <Text style={styles.lineNum}>{String(i + 1).padStart(2, '0')}</Text>
              <View style={styles.flex}>
                <Text variant="title">{l.name}</Text>
                <Text variant="caption" tone="tertiary">
                  {l.slot}
                </Text>
              </View>
              {l.slot.toLowerCase().includes('pro') ? <Tag label="Pro-night" tint="pink" /> : null}
            </View>
          ))}

          <Text variant="h2" style={styles.h}>
            passes
          </Text>
          <View style={styles.passes}>
            {f.passes.map((p) => {
              const on = chosen === p.id;
              return (
                <Pressable key={p.id} onPress={() => !f.my_pass && setPass(p.id)} style={[styles.pass, on && styles.passOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <View style={styles.flex}>
                    <Text variant="title">{p.name}</Text>
                    <Text variant="caption" tone="tertiary">
                      {p.perks}
                    </Text>
                  </View>
                  <Text style={styles.price}>{price(p.price)}</Text>
                </Pressable>
              );
            })}
          </View>

          {f.my_pass ? (
            <Animated.View entering={reduce ? undefined : ZoomIn.springify().damping(14)} style={styles.got}>
              <Icon name="ticket" size={22} color={color.sticker.mint} />
              <Text variant="bodyMedium" style={styles.flex}>
                pass secured. check in at the gate to earn the {f.name} badge.
              </Text>
            </Animated.View>
          ) : null}

          <Text variant="h2" style={styles.h}>
            go with people
          </Text>
          <View style={styles.actions}>
            <Pressable
              onPress={() =>
                squad.mutate(f.id, {
                  onSuccess: (gid) => {
                    haptics.success();
                    router.push({ pathname: '/campus/group/[id]', params: { id: gid } });
                  },
                })
              }
              style={styles.action}
              accessibilityRole="button"
            >
              <View style={[styles.actionIcon, { backgroundColor: color.sticker.pinkSoft }]}>
                <Icon name="confetti" size={22} color={color.sticker.pink} />
              </View>
              <Text variant="title">Form a fest squad</Text>
              <Text variant="caption" tone="tertiary">
                a group chat for passes, outfits, plans
              </Text>
            </Pressable>
            {f.pro_night ? (
              <Pressable onPress={() => router.push('/plusone/new')} style={styles.action} accessibilityRole="button">
                <View style={[styles.actionIcon, { backgroundColor: color.sticker.lilacSoft }]}>
                  <Icon name="users" size={22} color={color.sticker.lilac} />
                </View>
                <Text variant="title">Find a +1</Text>
                <Text variant="caption" tone="tertiary">
                  for {f.pro_night}'s pro-night
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.badgeRow}>
            <Badge badge={{ id: 'fest', name: f.name, subtitle: 'Fest badge', icon_key: 'ticket', status: f.my_pass ? 'verified' : 'pending' }} />
            <Text variant="secondary" tone="secondary" style={styles.flex}>
              Check in at the fest and the {f.name} badge lands on your profile. Proof you were there.
            </Text>
          </View>
        </View>
      </ScrollView>

      {!f.my_pass ? (
        <View style={styles.footer}>
          <SafeAreaView edges={['bottom']}>
            <Button
              title={`Get ${f.passes.find((p) => p.id === chosen)?.name ?? 'a pass'} · ${price(f.passes.find((p) => p.id === chosen)?.price ?? 0)}`}
              variant="brand"
              loading={getPass.isPending}
              onPress={() =>
                chosen &&
                getPass.mutate(
                  { id: f.id, pass_id: chosen },
                  {
                    onSuccess: () => {
                      haptics.success();
                      toast(`You're going to ${f.name}.`);
                    },
                  },
                )
              }
            />
          </SafeAreaView>
        </View>
      ) : null}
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
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  barRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: space.sm,
    paddingRight: screenPadding,
  },
  heroText: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    bottom: space.lg,
    gap: 4,
  },
  title: {
    fontFamily: font.black,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.4,
    color: color.text.primary,
  },
  going: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  faces: {
    flexDirection: 'row',
  },
  face: {
    borderRadius: 19,
    borderWidth: 2,
    borderColor: color.bg.raised,
  },
  h: {
    marginTop: space.xxl,
    marginBottom: space.md,
  },
  lineup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  lineNum: {
    fontFamily: font.black,
    fontSize: 22,
    lineHeight: 26,
    color: color.text.primary,
    width: 34,
  },
  passes: {
    gap: space.sm,
  },
  pass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  passOn: {
    borderColor: color.accent.text,
  },
  price: {
    fontFamily: font.black,
    fontSize: 18,
    lineHeight: 22,
    color: color.text.primary,
  },
  got: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.sticker.mintSoft,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  action: {
    flex: 1,
    padding: space.lg,
    gap: 4,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    marginTop: space.xxl,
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
