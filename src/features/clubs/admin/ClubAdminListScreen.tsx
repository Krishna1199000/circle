import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Divider, Header, Icon, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { useClubAdminVenues } from '../api';

const ROLE: Record<string, string> = { owner: 'Owner', manager: 'Manager', door: 'Door', admin: 'Circle admin' };

/** Clubs you run on Circle: nights, the floor map, the door. */
export function ClubAdminListScreen() {
  const router = useRouter();
  const venues = useClubAdminVenues();

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header back overline="For clubs" title="Club dashboard" />
        {venues.isError ? (
          <StateView icon="stage" title="Couldn't load your clubs." actionLabel="Try again" onAction={() => venues.refetch()} />
        ) : venues.isPending ? (
          <View style={styles.gap}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={64} corner={radius.sm} />
            ))}
          </View>
        ) : venues.data.length === 0 ? (
          <StateView
            icon="key"
            title="No clubs yet."
            body="Club owners and their teams get access from Circle. Once you're added, your club shows up here."
          />
        ) : (
          venues.data.map((v, i) => (
            <React.Fragment key={v.id}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                style={styles.row}
                onPress={() => router.push({ pathname: '/club-admin/[id]', params: { id: v.id } })}
                accessibilityRole="button"
              >
                <View style={styles.flex}>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {v.name}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {[ROLE[v.role] ?? v.role, v.upcoming > 0 ? `${v.upcoming} upcoming` : 'No nights yet', v.has_layout ? null : 'No floor map'].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Icon name="chevron" size={18} color={color.text.tertiary} />
              </Pressable>
            </React.Fragment>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.xxxl },
  gap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  flex: { flex: 1, gap: 2 },
}));
