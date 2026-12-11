import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { env } from '@/lib/env';
import { Icon } from './icons';
import { Text } from './Text';
import { color, radius, space, themedStyles } from './tokens';

const TILE = 256;
/** Esri's dark grey canvas: keyless basemap tiles (attribution required). */
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';

/** Opens Google Maps (app or web) for a place or "lat,lng"; needs no API key. */
export const googleMapsUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

function worldPx(lat: number, lng: number, z: number) {
  const scale = TILE * 2 ** z;
  const x = ((lng + 180) / 360) * scale;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale;
  return { x, y };
}

/** Dark Google static map, when a key is configured. */
function staticUrl(lat: number, lng: number, zoom: number, w: number, h: number) {
  const style = [
    'element:geometry|color:0x16171a',
    'element:labels.text.fill|color:0x8a8a8f',
    'element:labels.text.stroke|color:0x111113',
    'feature:road|element:geometry|color:0x2a2b2f',
    'feature:water|element:geometry|color:0x0b1622',
    'feature:poi|visibility:off',
    'feature:transit|visibility:off',
  ]
    .map((s) => `&style=${encodeURIComponent(s)}`)
    .join('');
  return `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=${zoom}&size=${Math.round(w)}x${Math.round(h)}&scale=2${style}&key=${env.googleMapsKey}`;
}

/**
 * Map preview. Exact places get a pin; approximate ones (before you're going) get a soft area,
 * so nobody can find the door early. Tap to open Google Maps.
 */
export function MapPreview({
  lat,
  lng,
  label,
  exact = true,
  height = 180,
  zoom = 15,
  interactive = true,
}: {
  lat: number;
  lng: number;
  label?: string;
  exact?: boolean;
  height?: number;
  zoom?: number;
  interactive?: boolean;
}) {
  const [w, setW] = useState(0);
  const z = exact ? zoom : zoom - 1;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const tiles: { key: string; uri: string; labels: string; left: number; top: number }[] = [];
  if (w > 0 && !env.googleMapsKey) {
    const c = worldPx(lat, lng, z);
    const x0 = c.x - w / 2;
    const y0 = c.y - height / 2;
    const n = 2 ** z;
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + w) / TILE); tx++) {
      for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + height) / TILE); ty++) {
        const wx = ((tx % n) + n) % n;
        tiles.push({
          key: `${tx}-${ty}`,
          uri: `${ESRI}/World_Dark_Gray_Base/MapServer/tile/${z}/${ty}/${wx}`,
          labels: `${ESRI}/World_Dark_Gray_Reference/MapServer/tile/${z}/${ty}/${wx}`,
          left: tx * TILE - x0,
          top: ty * TILE - y0,
        });
      }
    }
  }

  const open = () => Linking.openURL(googleMapsUrl(exact ? `${lat},${lng}` : label ?? `${lat},${lng}`));

  return (
    <Pressable
      onPress={interactive ? open : undefined}
      disabled={!interactive}
      onLayout={onLayout}
      style={[styles.map, { height }]}
      accessibilityRole={interactive ? 'link' : undefined}
      accessibilityLabel={interactive ? `Open ${label ?? 'location'} in Google Maps` : `Map of ${label ?? 'the location'}`}
    >
      {env.googleMapsKey && w > 0 ? (
        <Image source={{ uri: staticUrl(lat, lng, z, w, height) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
      ) : (
        <>
          {tiles.map((t) => (
            <Image key={t.key} source={{ uri: t.uri }} style={[styles.tile, { left: t.left, top: t.top }]} transition={200} />
          ))}
          <View style={styles.deepen} pointerEvents="none" />
          {tiles.map((t) => (
            <Image key={`l-${t.key}`} source={{ uri: t.labels }} style={[styles.tile, { left: t.left, top: t.top }]} transition={200} />
          ))}
        </>
      )}

      <View style={styles.center} pointerEvents="none">
        {exact ? (
          <View style={styles.pinWrap}>
            <View style={styles.pinHalo} />
            <Icon name="pin" size={34} filled color={color.sticker.pink} />
          </View>
        ) : (
          <View style={styles.area} />
        )}
      </View>

      {!env.googleMapsKey ? (
        <Text style={styles.attribution} pointerEvents="none">
          © Esri · OpenStreetMap
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  map: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  deepen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.media.scrim,
  },
  tile: {
    position: 'absolute',
    width: TILE,
    height: TILE,
  },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
  },
  pinHalo: {
    position: 'absolute',
    bottom: -6,
    width: 14,
    height: 6,
    borderRadius: 7,
    backgroundColor: color.media.scrim,
  },
  area: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: color.fill.highlight,
    borderWidth: 1,
    borderColor: color.line.strong,
  },
  attribution: {
    position: 'absolute',
    right: space.xs,
    bottom: 2,
    fontSize: 11,
    lineHeight: 13,
    color: color.text.tertiary,
  },
}));
