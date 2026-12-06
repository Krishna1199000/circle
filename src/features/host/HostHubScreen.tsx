import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Header, Icon, Screen, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';

/** Cover photography for the menu below (Unsplash) */
const img = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&auto=format&fit=crop&q=80`;
import { PartyCard, Rail } from '@/features/explore/components';
import { useExploreList } from '@/features/explore/api';

const OPTIONS = [
  {
    id: 'party',
    title: 'Host a house party',
    body: 'Your place, your guest list. Approve who comes; the address stays private until you do.',
    image: img('1530103862676-de8c9debad1d', 900),
    href: '/host/party',
  },
  {
    id: 'club',
    title: 'Take over a club',
    body: 'Pick the room, book a DJ from five artist tiers, and we handle the venue.',
    image: img('1516450360452-9312f5e86fc7', 900),
    href: '/host/club',
  },
  {
    id: 'artist',
    title: 'Book an artist',
    body: 'DJs, singers, bands, comedians and photographers on Circle Stage. Pick a package, send a request.',
    image: img('1470225620780-dba8ba36b745', 900),
    href: '/artists',
  },
  {
    id: 'celebrate',
    title: 'Plan a celebration',
    body: 'Charter a yacht, book a casino night, or screen your own film in a private theatre.',
    image: img('1567899378494-47b22a2ae96a', 900),
    href: '/explore/list/celebrations',
  },
] as const;

/** "Book your own vibe": house parties, club nights, celebrations. */
export function HostHubScreen() {
  const router = useRouter();
  const parties = useExploreList('parties');
  const mine = parties.data?.kind === 'parties' ? parties.data.items.filter((p) => p.hosted_by_me) : [];

  return (
    <Screen scroll padded={false}>
      <View style={styles.padded}>
        <Header back overline="Host" title="Book your own vibe." />
      </View>

      <View style={styles.options}>
        {OPTIONS.map((o) => (
          <Pressable key={o.id} onPress={() => router.push(o.href as never)} style={styles.option} accessibilityRole="button" accessibilityLabel={o.title}>
            <Image source={{ uri: o.image }} style={styles.image} contentFit="cover" transition={300} />
            <View style={styles.text}>
              <Text variant="h2">{o.title}</Text>
              <Text variant="secondary" tone="secondary">
                {o.body}
              </Text>
            </View>
            <Icon name="chevron" size={16} color={color.text.tertiary} />
          </Pressable>
        ))}
      </View>

      {mine.length > 0 ? (
        <View style={styles.mine}>
          <Text variant="overline" tone="tertiary" style={styles.padded}>
            Your parties
          </Text>
          <Rail>
            {mine.map((p) => (
              <PartyCard key={p.id} party={p} onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })} />
            ))}
          </Rail>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  padded: {
    paddingHorizontal: screenPadding,
  },
  options: {
    paddingHorizontal: screenPadding,
    gap: space.xl,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  image: {
    width: 88,
    height: 110,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
  },
  text: {
    flex: 1,
    gap: space.xs,
  },
  mine: {
    marginTop: space.xxxl,
    paddingBottom: space.huge,
    gap: space.md,
  },
}));
