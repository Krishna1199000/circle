import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import {
  Button,
  Divider,
  Header,
  Icon,
  IconButton,
  Input,
  Screen,
  SkeletonPersonRow,
  StateView,
  Text,
  color,
  font,
  hairline,
  motion,
  radius,
  screenPadding,
  space,
  type IconName,
  themedStyles,
  enter,
  riseAt,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { BadgeReveal } from './BadgeReveal';
import { REJECTION_COPY, useCheckIn, useCheckInPlaces } from './api';
import type { CheckInPlace, CheckInResult } from '@/types/explore';

/** GPS error forgiven on top of the venue's size, and the worst accuracy accepted (same rule as the server) */
const GPS_SLACK_M = 20;
const MAX_ACCURACY_M = 50;
const radiusOf = (place: CheckInPlace | null) => place?.radius_m ?? 50;
/** Inside the venue by GPS: within its radius plus the phone's reported error (capped). */
const isInside = (fix: Fix | null, radius: number) =>
  !!fix && !fix.mocked && (fix.accuracy === null || fix.accuracy <= MAX_ACCURACY_M) && fix.distance <= radius + Math.min(fix.accuracy ?? 0, GPS_SLACK_M);

const CATEGORY_ICON: Record<string, IconName> = {
  club: 'music',
  bar: 'drink',
  lounge: 'drink',
  restaurant: 'dining',
  cafe: 'coffee',
  concert_venue: 'stage',
  outdoor: 'sports',
  event: 'ticket',
};

const fmtDistance = (m: number) => (m < 10 ? `${m.toFixed(1)} m` : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

interface Fix {
  distance: number;
  accuracy: number | null;
  mocked: boolean;
  coords: { lat: number; lng: number } | null;
}

/**
 * Live distance to the venue's check-in point. On device this follows GPS (best accuracy) and the
 * server re-checks the coordinates.
 */
function useLiveDistance(place: CheckInPlace | null): Fix | null {
  const [fix, setFix] = useState<Fix | null>(null);

  useEffect(() => {
    if (!place) return;
    setFix({ distance: place.distance_m, accuracy: null, mocked: false, coords: null });

    // Without the venue's check-in point, the server-reported distance is all there is
    if (!place.point) return;

    const point = place.point;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (loc) => {
      const coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      setFix({ distance: metresBetween(coords, point), accuracy: loc.coords.accuracy ?? null, mocked: !!loc.mocked, coords });
    })
      .then((s) => {
        if (cancelled) s.remove();
        else sub = s;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [place]);

  return fix;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const METER = 200;
const STROKE = 2;
const R = (METER - STROKE * 2) / 2;
const CIRC = 2 * Math.PI * R;

function DistanceMeter({ fix, start, radius }: { fix: Fix | null; start: number; radius: number }) {
  const within = isInside(fix, radius);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!fix) return;
    const span = Math.max(start - radius, 1);
    const p = within ? 1 : Math.max(0, Math.min(1, 1 - (fix.distance - radius) / span));
    progress.value = withSpring(p, motion.spring);
  }, [fix, start, within, progress, radius]);

  const wasWithin = useRef(false);
  useEffect(() => {
    if (within && !wasWithin.current) haptics.success();
    wasWithin.current = within;
  }, [within]);

  const ring = useAnimatedProps(() => ({ strokeDashoffset: CIRC * (1 - progress.value) }));

  return (
    <View style={styles.meter} accessibilityLabel={fix ? `${fmtDistance(fix.distance)} from the check-in point` : 'Locating'}>
      <Svg width={METER} height={METER} style={StyleSheet.absoluteFill}>
        <Circle cx={METER / 2} cy={METER / 2} r={R} stroke={color.line.subtle} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle
          cx={METER / 2}
          cy={METER / 2}
          r={R}
          stroke={within ? color.state.live : color.text.secondary}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${CIRC} ${CIRC}`}
          strokeLinecap="round"
          animatedProps={ring}
          transform={`rotate(-90 ${METER / 2} ${METER / 2})`}
        />
      </Svg>
      <Text style={styles.meterValue}>{fix ? fmtDistance(fix.distance) : '–'}</Text>
      <Text variant="caption" tone={within ? 'secondary' : 'tertiary'}>
        {within ? "You're inside" : 'to the venue'}
      </Text>
    </View>
  );
}

function CheckRow({ done, title, body, children }: { done: boolean; title: string; body: string; children?: React.ReactNode }) {
  return (
    <View style={styles.check}>
      <View style={[styles.checkDot, done && styles.checkDotDone]}>{done ? <Icon name="check" size={14} color={color.bg.base} /> : null}</View>
      <View style={styles.flex}>
        <Text variant="bodyMedium">{title}</Text>
        <Text variant="caption" tone="tertiary">
          {body}
        </Text>
        {children ? <View style={styles.checkBody}>{children}</View> : null}
      </View>
    </View>
  );
}

type CameraMode = 'photo' | 'scan' | null;

/** Check in → badge + automatic highlight. Choose place → be inside it → code → live photo. */
export function CheckInScreen() {
  const { venue } = useLocalSearchParams<{ venue?: string }>();
  const router = useRouter();
  const places = useCheckInPlaces();
  const checkIn = useCheckIn();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [picked, setPicked] = useState<CheckInPlace | null>(null);
  const [code, setCode] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; capturedAt: string } | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>(null);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Arriving from a venue page preselects it
  useEffect(() => {
    if (!picked && venue && places.data) {
      const match = places.data.find((p) => p.venue_id === venue);
      if (match) setPicked(match);
    }
  }, [venue, places.data, picked]);

  const fix = useLiveDistance(picked);
  const within = isInside(fix, radiusOf(picked));
  const weakGps = !!fix && fix.accuracy !== null && fix.accuracy > MAX_ACCURACY_M;

  const openCamera = async (mode: Exclude<CameraMode, null>) => {
    if (!permission?.granted) {
      if (permission?.canAskAgain === false) return Linking.openSettings();
      const res = await requestPermission();
      if (!res.granted) return;
    }
    setCameraMode(mode);
  };

  const capture = async () => {
    const shot = await camera.current?.takePictureAsync({ quality: 0.85, exif: false });
    if (!shot?.uri) return;
    haptics.light();
    setPhoto({ uri: shot.uri, capturedAt: new Date().toISOString() });
    setCameraMode(null);
  };

  const scanned = ({ data }: BarcodeScanningResult) => {
    const value = data.startsWith('circle:checkin:') ? data.slice('circle:checkin:'.length) : data;
    haptics.success();
    setCode(value.toUpperCase());
    setCameraMode(null);
  };

  const submit = () => {
    if (!picked || !fix || !photo) return;
    setError(null);
    checkIn.mutate(
      {
        place: picked,
        distanceM: fix.distance,
        accuracyM: fix.accuracy,
        isMocked: fix.mocked,
        coords: fix.coords,
        venueCode: code,
        photoUri: photo.uri,
        capturedAt: photo.capturedAt,
      },
      { onSuccess: setResult, onError: (e) => setError(friendlyError(e)) },
    );
  };

  // ── Result ──
  if (result) {
    return (
      <Screen footer={<Button title="Done" variant={result.status === 'verified' ? 'primary' : 'secondary'} onPress={() => router.back()} />}>
        <Header />
        {result.status === 'verified' ? (
          <Animated.View entering={enter.fade}>
            <BadgeReveal badge={result.badge} />
            <Text variant="h1">You're checked in.</Text>
            <Text variant="body" tone="secondary" style={styles.lead}>
              {result.badge.name} is on your badge shelf, and your photo is in your “{result.highlight}” highlight.
            </Text>
          </Animated.View>
        ) : result.status === 'pending' ? (
          <StateView
            icon="medal"
            title="Almost there."
            body={`You were at the venue and your photo is in. Without the venue code, someone on our team checks it, usually within the hour. It'll appear in your “${result.highlight}” highlight once verified.`}
          />
        ) : (
          <StateView icon="pin" title="We couldn't check you in." body={REJECTION_COPY[result.reason] ?? REJECTION_COPY.invalid_claim} />
        )}
      </Screen>
    );
  }

  // ── Camera (live photo or QR scan) ──
  if (cameraMode) {
    return (
      <View style={styles.full}>
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
          barcodeScannerSettings={cameraMode === 'scan' ? { barcodeTypes: ['qr'] } : undefined}
          onBarcodeScanned={cameraMode === 'scan' ? scanned : undefined}
        />
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <View style={styles.bar}>
            <IconButton name="close" onPress={() => setCameraMode(null)} accessibilityLabel="Close camera" />
            <Text variant="secondaryMedium">{cameraMode === 'scan' ? 'Scan the Circle code' : picked?.name}</Text>
            <View style={styles.barSpacer} />
          </View>
          {cameraMode === 'scan' ? (
            <View style={styles.scanFrame} pointerEvents="none" />
          ) : (
            <View style={styles.shutterWrap}>
              <Text variant="caption" tone="secondary" align="center">
                Live photos only. Your gallery can't be used for check-ins.
              </Text>
              <Pressable onPress={capture} style={styles.shutter} accessibilityRole="button" accessibilityLabel="Take photo">
                <View style={styles.shutterInner} />
              </Pressable>
            </View>
          )}
        </SafeAreaView>
      </View>
    );
  }

  // ── Choose a place ──
  if (!picked) {
    return (
      <Screen scroll>
        <Header back overline="Check in" title="Where are you?" />
        <Text variant="body" tone="secondary" style={styles.leadTop}>
          Check in where you are to earn the badge. Your verification photo goes into your highlights automatically.
        </Text>
        {places.isPending ? (
          <>
            <SkeletonPersonRow />
            <SkeletonPersonRow />
            <SkeletonPersonRow />
          </>
        ) : places.isError ? (
          <StateView title="Couldn't find places near you." actionLabel="Try again" onAction={() => places.refetch()} />
        ) : places.data?.length ? (
          places.data.map((p, i) => (
            <Animated.View key={p.venue_id} entering={riseAt(i, 60)}>
              {i > 0 ? <Divider /> : null}
              <Pressable onPress={() => setPicked(p)} style={styles.place} accessibilityRole="button" accessibilityLabel={`${p.name}, ${fmtDistance(p.distance_m)} away`}>
                <View style={styles.placeIcon}>
                  <Icon name={CATEGORY_ICON[p.category] ?? 'pin'} size={20} />
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyMedium" numberOfLines={1}>{p.name}</Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {p.event_name ? `${p.event_name}  ·  ` : ''}
                    {p.area}
                  </Text>
                </View>
                {p.detected ? (
                  <View style={styles.here}>
                    <View style={styles.liveDot} />
                    <Text variant="caption" tone="secondary">
                      You're here
                    </Text>
                  </View>
                ) : (
                  <Text variant="caption" tone="tertiary">
                    {fmtDistance(p.distance_m)}
                  </Text>
                )}
              </Pressable>
            </Animated.View>
          ))
        ) : (
          <StateView icon="pin" title="No venues around you." body="Check-ins work at clubs, restaurants and events on Circle." />
        )}
      </Screen>
    );
  }

  // ── Verify ──
  const tooFar = !!fix && !within && !picked.detected;
  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          {error ? (
            <Text variant="caption" tone="danger" align="center">
              {error}
            </Text>
          ) : null}
          <Button title={code.trim() ? 'Check in' : 'Check in without code'} onPress={submit} disabled={!within || !photo} loading={checkIn.isPending} />
        </View>
      }
    >
      <View style={styles.topBar}>
        <IconButton name="back" onPress={() => (venue ? router.back() : setPicked(null))} accessibilityLabel="Back" />
      </View>
      <Text variant="overline" tone="tertiary">
        Check in
      </Text>
      <Text variant="h1" style={styles.title}>
        {picked.name}
      </Text>
      <Text variant="secondary" tone="tertiary">
        {picked.event_name ? `${picked.event_name}  ·  ` : ''}
        {picked.area}
      </Text>

      <DistanceMeter fix={fix} start={picked.distance_m} radius={radiusOf(picked)} />

      {fix?.mocked ? (
        <Text variant="caption" tone="danger" align="center" style={styles.meterNote}>
          Simulated location detected. Check-ins need your real location.
        </Text>
      ) : weakGps ? (
        <Text variant="caption" tone="tertiary" align="center" style={styles.meterNote}>
          {`GPS is weak right now (±${Math.round(fix?.accuracy ?? 0)} m). Step near a window or the entrance for a few seconds.`}
        </Text>
      ) : tooFar ? (
        <Text variant="caption" tone="tertiary" align="center" style={styles.meterNote}>
          You're {fmtDistance(fix.distance)} away. Check-ins only work at the venue.
        </Text>
      ) : (
        <Text variant="caption" tone="tertiary" align="center" style={styles.meterNote}>
          {within ? 'Hold here while you finish.' : 'Walk to the entrance or bar. Look for the Circle code.'}
          {fix?.accuracy ? `  GPS ±${Math.round(fix.accuracy)} m` : ''}
        </Text>
      )}

      <View style={styles.checks}>
        <CheckRow done={within} title="At the venue" body={`Inside ${picked.name}, by GPS (within ${radiusOf(picked)} m of it).`} />
        <CheckRow done={!!code.trim()} title="Venue code" body="Printed at the bar or entrance, changes nightly. Makes it instant.">
          <Input
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            placeholder="e.g. SOHO-7K2Q"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={16}
            trailing={<IconButton name="qr" size={20} onPress={() => openCamera('scan')} accessibilityLabel="Scan code" />}
          />
        </CheckRow>
        <CheckRow done={!!photo} title="Live photo" body="Taken now, in Circle. It becomes part of your highlights.">
          {photo ? (
            <View style={styles.photoRow}>
              <Image source={{ uri: photo.uri }} style={styles.thumb} contentFit="cover" />
              <Button title="Retake" variant="ghost" size="md" onPress={() => openCamera('photo')} />
            </View>
          ) : (
            <Button title="Take photo" variant="secondary" size="md" onPress={() => openCamera('photo')} disabled={tooFar} style={styles.startAlign} />
          )}
        </CheckRow>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  full: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
  },
  barSpacer: {
    width: 44,
  },
  scanFrame: {
    alignSelf: 'center',
    width: 240,
    height: 240,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.text.primary,
  },
  shutterWrap: {
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: screenPadding,
    paddingBottom: space.xl,
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: color.text.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: color.text.primary,
  },
  lead: {
    marginTop: space.sm,
  },
  leadTop: {
    marginBottom: space.xl,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  placeIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  here: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.live,
  },
  topBar: {
    marginLeft: -space.md,
    paddingTop: space.sm,
    marginBottom: space.lg,
  },
  title: {
    marginTop: space.sm,
  },
  meter: {
    width: METER,
    height: METER,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.xxl,
  },
  meterValue: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 52,
    color: color.text.primary,
  },
  meterNote: {
    marginTop: space.lg,
  },
  checks: {
    marginTop: space.xxl,
    gap: space.xl,
  },
  check: {
    flexDirection: 'row',
    gap: space.lg,
  },
  checkDot: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkDotDone: {
    backgroundColor: color.state.live,
    borderColor: color.state.live,
  },
  checkBody: {
    marginTop: space.md,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  startAlign: {
    alignSelf: 'flex-start',
  },
  demoHint: {
    marginTop: space.xl,
  },
  footer: {
    gap: space.sm,
  },
}));
