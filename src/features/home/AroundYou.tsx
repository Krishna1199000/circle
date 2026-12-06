import React from 'react';
import { ScrollView, View } from 'react-native';
import { Skeleton, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import type { ScenePerson } from '@/types/scene';
import { useAroundYou, useSceneRadius } from './api';
import { PersonTile } from './PersonTile';

const TILE = 150;

/** People on Circle within the chosen radius, wherever they are (not only at venues). Distance is a band, never exact. */
export function AroundYou() {
  const people = useAroundYou();
  const km = useSceneRadius((s) => s.radius) / 1000;

  if (people.isPending) {
    return (
      <View style={styles.row}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={TILE} height={196} corner={radius.lg} />
        ))}
      </View>
    );
  }

  if (people.isError) {
    return (
      <Text variant="caption" tone="tertiary">
        Couldn't load people around you. Pull down to retry.
      </Text>
    );
  }

  return (
    <View style={styles.wrap}>
      <Text variant="overline" tone="tertiary">
        {people.data.length ? `Around you · ${people.data.length} within ${km} km` : `No one on Circle within ${km} km right now`}
      </Text>
      {people.data.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
          {people.data.map((p) => {
            const person: ScenePerson = {
              user_id: p.user_id,
              initial: p.initial,
              first_name: null,
              photo: p.photo_path ?? null,
              age: p.age,
              gender: 'nonbinary',
              compatibility: p.compatibility,
              badges: p.badges,
              here_min: 0,
              connected: false,
              request_state: p.request_state === 'sent' || p.request_state === 'received' ? p.request_state : null,
              incoming_request_id: null,
            };
            return (
              <View key={p.user_id} style={styles.item}>
                <PersonTile person={person} width={TILE} />
                <View style={styles.distance}>
                  {p.active_now ? <View style={styles.live} /> : null}
                  <Text variant="caption" tone="secondary">
                    {p.distance_band} away
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.sm,
  },
  scroller: {
    flexGrow: 0,
    marginHorizontal: -screenPadding,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: screenPadding,
  },
  item: {
    gap: space.xs,
  },
  distance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: space.xs,
  },
  live: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: color.state.live,
  },
}));
