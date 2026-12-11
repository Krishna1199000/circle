import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated from 'react-native-reanimated';
import { Button, Chip, Divider, Icon, LoadingView, Screen, StateView, Text, color, hairline, radius, screenPadding, space, type IconName, themedStyles, enter } from '@/ui';
import { haptics } from '@/lib/haptics';
import { DetailHero } from '@/features/explore/DetailHero';
import { compact, nextDays, price } from '@/features/explore/format';
import { AvailabilityChips, Stars } from './components';
import { useArtist } from './api';
import type { InviteLink } from '@/types/explore';

const LINK_ICON: Record<InviteLink['kind'], IconName> = { spotify: 'spotify', youtube: 'youtube', instagram: 'instagram', maps: 'map', link: 'link' };

/** An artist's Stage page: photos, packages, work samples, availability, reviews. */
export function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const artist = useArtist(id);
  const [pkg, setPkg] = useState<string | null>(null);
  const days = useMemo(() => nextDays(21), []);

  if (artist.isPending) return <LoadingView />;
  if (artist.isError || !artist.data) {
    return (
      <Screen>
        <StateView title="This artist isn't available." actionLabel="Back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const a = artist.data;
  const selected = a.packages.find((p) => p.id === pkg) ?? a.packages[0];

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <DetailHero images={a.photos}>
          <Text variant="overline" tone="secondary">
            {a.kind} · {a.city}
          </Text>
          <View style={styles.nameRow}>
            <Text variant="display" numberOfLines={2} style={styles.shrink}>
              {a.stage_name}
            </Text>
            {a.verified ? <Icon name="verified" size={24} filled color={color.text.primary} /> : null}
          </View>
        </DetailHero>

        <Animated.View entering={enter.fade} style={styles.body}>
          <View style={styles.stats}>
            <View style={styles.stat}>
              {a.reviews_count ? (
                <>
                  <View style={styles.inline}>
                    <Text variant="h2">{a.rating.toFixed(1)}</Text>
                    <Stars rating={a.rating} />
                  </View>
                  <Text variant="caption" tone="tertiary">
                    {compact(a.reviews_count)} reviews
                  </Text>
                </>
              ) : (
                <>
                  <Text variant="h2">New</Text>
                  <Text variant="caption" tone="tertiary">
                    on Circle Stage
                  </Text>
                </>
              )}
            </View>
            <View style={styles.stat}>
              <Text variant="h2">{compact(a.bookings_count)}</Text>
              <Text variant="caption" tone="tertiary">
                bookings
              </Text>
            </View>
            <View style={styles.stat}>
              <Text variant="h2">{price(a.price_from)}</Text>
              <Text variant="caption" tone="tertiary">
                from
              </Text>
            </View>
          </View>

          <View style={styles.tags}>
            {a.tags.map((t) => (
              <Chip key={t} label={t} kind="static" />
            ))}
          </View>

          {a.bio ? (
            <Text variant="body" tone="secondary">
              {a.bio}
            </Text>
          ) : null}

          <View style={styles.facts}>
            <Fact icon="sound" text={a.equipment ? 'Brings own equipment' : 'Uses your equipment'} />
            <Fact icon="pin" text={a.travels ? 'Travels across the city' : `Plays in ${a.city} only`} />
            {!a.verified ? <Fact icon="shield" text="Verification pending" /> : null}
          </View>

          <Divider />

          <View style={styles.block}>
            <Text variant="title">Packages</Text>
            {a.packages.map((p) => {
              const on = selected?.id === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    haptics.selection();
                    setPkg(p.id);
                  }}
                  style={[styles.pkg, on && styles.pkgOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${p.name}, ${p.duration}, ${price(p.price)}`}
                >
                  <View style={styles.flex}>
                    <Text numberOfLines={1} variant="bodyMedium">{p.name}</Text>
                    <Text variant="caption" tone="tertiary">
                      {p.duration}
                      {p.description ? ` · ${p.description}` : ''}
                    </Text>
                  </View>
                  <Text variant="title">{price(p.price)}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.block}>
            <Text variant="title">Availability</Text>
            <AvailabilityChips artist={a} days={days} value={null} />
          </View>

          {a.links.length ? (
            <View style={styles.block}>
              <Text variant="title">Hear and see their work</Text>
              {a.links.map((l) => (
                <Pressable key={l.id} onPress={() => Linking.openURL(l.url)} style={styles.link} accessibilityRole="link" accessibilityLabel={l.title}>
                  <Icon name={LINK_ICON[l.kind]} size={22} />
                  <Text variant="bodyMedium" style={styles.flex} numberOfLines={1}>
                    {l.title}
                  </Text>
                  <Icon name="external" size={14} color={color.text.tertiary} />
                </Pressable>
              ))}
            </View>
          ) : null}

          {a.reviews.length ? (
            <View style={styles.block}>
              <Text variant="title">Reviews</Text>
              {a.reviews.map((r) => (
                <View key={r.id} style={styles.review}>
                  <View style={styles.inline}>
                    <Text numberOfLines={1} variant="secondaryMedium">{r.name}</Text>
                    <Stars rating={r.rating} size={10} />
                  </View>
                  <Text variant="secondary" tone="secondary">
                    {r.body}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </Animated.View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <View style={styles.footerInner}>
          {a.is_mine ? (
            <Button title="Edit your Stage profile" variant="secondary" onPress={() => router.push('/stage/edit')} />
          ) : (
            <View style={styles.bookRow}>
              <View style={styles.flex}>
                <Text variant="caption" tone="tertiary">
                  {selected?.name}
                </Text>
                <Text variant="h2">{selected ? price(selected.price) : ''}</Text>
              </View>
              <Button
                title="Book"
                variant="brand"
                onPress={() => router.push({ pathname: '/artists/book/[id]', params: { id: a.id, package: selected?.id ?? '' } })}
                style={styles.bookBtn}
              />
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={16} color={color.text.secondary} />
      <Text variant="secondary" tone="secondary">
        {text}
      </Text>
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
  shrink: {
    flexShrink: 1,
  },
  scroll: {
    paddingBottom: space.huge * 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
    gap: space.xl,
  },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
  },
  stat: {
    flex: 1,
    padding: space.md,
    gap: 2,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  facts: {
    gap: space.sm,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  block: {
    gap: space.md,
  },
  pkg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  pkgOn: {
    borderColor: color.accent.text,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  review: {
    gap: space.xs,
    paddingBottom: space.md,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
  footerInner: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  bookBtn: {
    minWidth: 140,
  },
}));
