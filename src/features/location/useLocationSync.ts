import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useLastFix, useLocationPermission } from './store';

const MIN_INTERVAL_MS = 60_000; // at most every 60 s
const MIN_MOVE_M = 100; // or when moved > 100 m
const HEARTBEAT_MS = 5 * 60_000; // stay "active" (users drop out of Nearby after 30 min)
const VENUE_SYNC_MOVE_M = 2_000;
const VENUE_SYNC_MS = 30 * 60_000;

interface Fix {
  lat: number;
  lng: number;
  at: number;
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
      useLastFix.getState().set(here.lat, here.lng);
      if (lastSent && !force) {
        const elapsed = now - lastSent.at;
        const moved = metresBetween(lastSent, here);
        if (elapsed < MIN_INTERVAL_MS) return;
        if (moved < MIN_MOVE_M && elapsed < HEARTBEAT_MS) return;
      }
      lastSent = { ...here, at: now };

      const { error } = await supabase.rpc('update_location', {
        lat: here.lat,
        lng: here.lng,
        accuracy: loc.coords.accuracy ?? 999,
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
        lastVenueSync = { ...here, at: now };
        qc.invalidateQueries({ queryKey: ['explore'] });
      }
    };

    (async () => {
      try {
        const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        await send(first, true);
        watcher = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: MIN_MOVE_M, timeInterval: MIN_INTERVAL_MS },
          (loc) => send(loc),
        );
        heartbeat = setInterval(async () => {
          const loc = await Location.getLastKnownPositionAsync();
          if (loc) send(loc);
        }, HEARTBEAT_MS);
      } catch {
        // Location services off — Nearby shows its own designed state
      }
    })();

    return () => {
      cancelled = true;
      watcher?.remove();
      if (heartbeat) clearInterval(heartbeat);
    };
  }, [enabled, permission, qc]);
}
