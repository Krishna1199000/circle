import * as Location from 'expo-location';
import { create } from 'zustand';

type Permission = 'unknown' | 'granted' | 'denied';

interface LocationState {
  permission: Permission;
  canAskAgain: boolean;
  refresh: () => Promise<void>;
  request: () => Promise<Permission>;
}

export const useLocationPermission = create<LocationState>((set) => ({
  permission: 'unknown',
  canAskAgain: true,
  refresh: async () => {
    const res = await Location.getForegroundPermissionsAsync();
    set({ permission: res.granted ? 'granted' : 'denied', canAskAgain: res.canAskAgain });
  },
  request: async () => {
    const res = await Location.requestForegroundPermissionsAsync();
    const permission: Permission = res.granted ? 'granted' : 'denied';
    set({ permission, canAskAgain: res.canAskAgain });
    return permission;
  },
}));

/**
 * This device's last position, rounded to ~1 km. Stays on the device: used to ask the live-data API for
 * places near you (venues are public). It's never shown to or sent to other people.
 */
export const useLastFix = create<{ fix: { lat: number; lng: number } | null; set: (lat: number, lng: number) => void }>((set) => ({
  fix: null,
  set: (lat, lng) => set({ fix: { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 } }),
}));
