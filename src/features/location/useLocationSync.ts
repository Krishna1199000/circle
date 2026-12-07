import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useLastFix, useLocationPermission } from './store';

const MIN_INTERVAL_MS = 60_000; // at most every 60 s
const MIN_MOVE_M = 100; // or when moved > 100 m
const HEARTBEAT_MS = 4 * 60_000; // a fresh fix this often keeps you "here" at a venue and active in Nearby
const SHARPER = 0.5; // resend without moving when the fix is at least twice as precise (indoors → by a window)
const VENUE_SYNC_MOVE_M = 2_000;
const VENUE_SYNC_MS = 30 * 60_000;

interface Fix {
  lat: number;
  lng: number;
  at: number;
  acc: number;
}

function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Sends the user's position to the server while the app is open (claude.md §7.2).
 * Coordinates only ever go to our own backend — never to other clients.
 */
export function useLocationSync(enabled: boolean) {
  const qc = useQueryClient();
  const permission = useLocationPermission((s) => s.permission);
  const refreshPermission = useLocationPermission((s) => s.refresh);

  useEffect(() => {
    refreshPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  useEffect(() => {
    if (!enabled || permission !== 'granted') return;

    let cancelled = false;
    let watcher: Location.LocationSubscription | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let lastSent: Fix | null = null;
    let lastVenueSync: Fix | null = null;

    const send = async (loc: Location.LocationObject, force = false) => {
      const now = Date.now();
      const here = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      const acc = loc.coords.accuracy ?? 999;
      useLastFix.getState().set(here.lat, here.lng);
      if (lastSent && !force) {
        const elapsed = now - lastSent.at;
        const moved = metresBetween(lastSent, here);
        const sharper = acc <= lastSent.acc * SHARPER;
        if (elapsed < MIN_INTERVAL_MS) return;
        if (moved < MIN_MOVE_M && !sharper && elapsed < HEARTBEAT_MS - 5_000) return;
      }
      lastSent = { ...here, at: now, acc };

      const { error } = await supabase.rpc('update_location', {
        lat: here.lat,
        lng: here.lng,
        accuracy: acc,
        // Android reports mock providers; the server refuses check-ins from them (§7.1)
        mocked: loc.mocked ?? false,
      });
      if (cancelled || error) return;
      qc.invalidateQueries({ queryKey: ['venue', 'current'] });
      qc.invalidateQueries({ queryKey: ['nearby'] });
      qc.invalidateQueries({ queryKey: ['scene'] });

      // Real venues around you go into the database when Explore loads nearby places (server/places.js),
      // which is what venue mode and check-ins use. Refresh the scene when you've moved a fair way.
      const venueDue =
        !lastVenueSync ||
        now - lastVenueSync.at > VENUE_SYNC_MS ||
        metresBetween(lastVenueSync, here) > VENUE_SYNC_MOVE_M;
      if (venueDue) {
        lastVenueSync = { ...here, at: now, acc };
        qc.invalidateQueries({ queryKey: ['explore'] });
      }
    };

    (async () => {
      try {
        // A rough fix right away (Nearby), then a precise one: "who's here" at a club needs metres, not blocks
        const rough = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000 });
        if (cancelled) return;
        if (rough) await send(rough, true);
        const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (cancelled) return;
        await send(first, true);
        watcher = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: MIN_MOVE_M, timeInterval: MIN_INTERVAL_MS },
          (loc) => send(loc),
        );
        heartbeat = setInterval(async () => {
          // A fresh fix, not the cached one: standing still inside a club must still count as being there
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() =>
            Location.getLastKnownPositionAsync(),
          );
          if (loc && !cancelled) send(loc);
        }, HEARTBEAT_MS);
      } catch {
        // Location services off — Nearby shows its own designed state
      }
    })();

    // Back in the app: a fresh fix straight away (you may have walked into a club with the phone in your pocket)
    const resumed = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
        .then((loc) => {
          if (!cancelled) send(loc, true);
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      resumed.remove();
      watcher?.remove();
      if (heartbeat) clearInterval(heartbeat);
    };
  }, [enabled, permission, qc]);
}
