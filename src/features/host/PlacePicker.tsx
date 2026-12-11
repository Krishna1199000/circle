import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button, Icon, Input, MapPreview, Spinner, Text, color, hairline, radius, space, toast, themedStyles } from '@/ui';
import { liveGet, liveGetOrThrow, qs } from '@/lib/liveApi';
import type { InvitePlace } from '@/types/explore';

export type PickedPlace = Omit<InvitePlace, 'exact'>;

interface Suggestion {
  id: string;
  name: string;
  address: string;
}

/** "14th Road, Bandra West, Mumbai 400050" → "Bandra West": what the public sees before guests are approved. */
export const areaFrom = (address: string) => {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length >= 3 ? parts[parts.length - 2] : parts[0] ?? '';
};

/** Suggestions from Google Places, through Circle's server (the key never ships in the app). */
async function search(q: string): Promise<Suggestion[]> {
  if (q.trim().length < 2) return [];
  const r = await liveGet<{ items: Suggestion[] }>(`places/autocomplete?${qs({ q: q.trim() })}`);
  if (!r) throw new Error('not_configured');
  return r.items;
}

async function resolve(s: Suggestion): Promise<PickedPlace> {
  const v = await liveGetOrThrow<{ name: string; address?: string; point: { lat: number; lng: number } | null }>(`places/${encodeURIComponent(s.id)}`);
  if (!v.point) throw new Error('no_location');
  return { name: v.name || s.name, address: v.address || s.address, lat: v.point.lat, lng: v.point.lng };
}

/** Search a place (Google Places) or use where you are; shows it on a map. */
export function PlacePicker({ value, onChange }: { value: PickedPlace | null; onChange: (p: PickedPlace | null) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (value) return;
    let live = true;
    const t = setTimeout(() => {
      search(q)
        .then((r) => {
          if (!live) return;
          setOff(false);
          setResults(r.slice(0, 6));
        })
        .catch(() => {
          if (!live) return;
          setOff(q.trim().length >= 2);
          setResults([]);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, value]);

  const pick = async (s: Suggestion) => {
    setBusy(true);
    try {
      onChange(await resolve(s));
    } catch {
      toast('Couldn’t load that place. Try another.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const here = async () => {
    setBusy(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('denied');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude: lat, longitude: lng } = pos.coords;
      let address = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      let name = 'My place';
      try {
        const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (g) {
          address = [g.name, g.street, g.district ?? g.subregion, g.city, g.postalCode].filter(Boolean).join(', ');
          name = g.name ?? name;
        }
      } catch {
        // reverse geocoding isn't available everywhere (e.g. web); coordinates still work
      }
      onChange({ name, address, lat, lng });
    } catch {
      toast('Allow location to use where you are, or search instead.');
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <Animated.View entering={FadeIn.duration(250)} style={styles.picked}>
        <MapPreview lat={value.lat} lng={value.lng} label={value.address} height={160} interactive={false} />
        <View style={styles.pickedRow}>
          <Icon name="pin" size={18} filled color={color.text.primary} />
          <View style={styles.flex}>
            <Text variant="bodyMedium" numberOfLines={1}>
              {value.name}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={2}>
              {value.address}
            </Text>
          </View>
          <Button title="Change" variant="ghost" size="md" onPress={() => onChange(null)} />
        </View>
      </Animated.View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Input value={q} onChangeText={setQ} placeholder="Search an address or place" trailing={busy ? <Spinner size={16} /> : <Icon name="search" size={18} color={color.text.tertiary} />} />
      <Pressable onPress={here} style={styles.row} accessibilityRole="button" accessibilityLabel="Use my current location">
        <View style={[styles.rowIcon, styles.hereIcon]}>
          <Icon name="nearby" size={16} filled color={color.accent.on} />
        </View>
        <Text variant="bodyMedium">Use my current location</Text>
      </Pressable>
      {results.map((r) => (
        <Pressable key={r.id} onPress={() => pick(r)} style={styles.row} accessibilityRole="button" accessibilityLabel={`${r.name}, ${r.address}`}>
          <View style={styles.rowIcon}>
            <Icon name="pin" size={16} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyMedium" numberOfLines={1}>
              {r.name}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {r.address}
            </Text>
          </View>
        </Pressable>
      ))}
      {off ? (
        <Text variant="caption" tone="tertiary">
          Address search isn’t available right now. Use where you are instead.
        </Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  wrap: {
    gap: space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  hereIcon: {
    backgroundColor: color.accent.primary,
  },
  picked: {
    gap: space.md,
  },
  pickedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
}));
