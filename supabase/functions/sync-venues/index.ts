// Pulls venues around a point from Google Places API (New) into `venues` (claude.md §7.4).
// Called by the app, throttled client-side (moved > 2 km or 30 min since last sync).
//
// Secret: GOOGLE_PLACES_API_KEY

import { adminClient, callerFrom, corsHeaders, env, json } from '../_shared/clients.ts';

type Category = 'club' | 'bar' | 'restaurant' | 'cafe';

// Geofence radius by category (metres). Venues without a polygon use a circle.
const RADIUS: Record<Category, number> = { club: 60, bar: 40, restaurant: 35, cafe: 25 };

const TYPE_TO_CATEGORY: Record<string, Category> = {
  night_club: 'club',
  bar: 'bar',
  restaurant: 'restaurant',
  cafe: 'cafe',
  coffee_shop: 'cafe',
};

interface Place {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  types?: string[];
  formattedAddress?: string;
}

async function searchNearby(lat: number, lng: number, includedTypes: string[]): Promise<Place[]> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env('GOOGLE_PLACES_API_KEY'),
      'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.primaryType,places.types,places.formattedAddress',
    },
    body: JSON.stringify({
      includedTypes,
      maxResultCount: 20,
      rankPreference: 'DISTANCE',
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 2000 } },
    }),
  });
  if (!res.ok) {
    console.error('places error', res.status, await res.text());
    return [];
  }
  const body = (await res.json()) as { places?: Place[] };
  return body.places ?? [];
}

function categoryOf(place: Place): Category | null {
  const candidates = [place.primaryType, ...(place.types ?? [])];
  for (const t of candidates) {
    if (t && TYPE_TO_CATEGORY[t]) return TYPE_TO_CATEGORY[t];
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const user = await callerFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);

  const { lat, lng } = (await req.json()) as { lat?: number; lng?: number };
  if (typeof lat !== 'number' || typeof lng !== 'number') return json({ error: 'invalid_location' }, 400);

  // Two searches so nightlife isn't crowded out by restaurants
  const [nightlife, food] = await Promise.all([
    searchNearby(lat, lng, ['night_club', 'bar']),
    searchNearby(lat, lng, ['restaurant', 'cafe']),
  ]);

  const rows = [...nightlife, ...food]
    .map((p) => {
      const category = categoryOf(p);
      if (!category || !p.location || !p.displayName) return null;
      return {
        place_provider_id: `google:${p.id}`,
        name: p.displayName.text,
        category,
        geog: `SRID=4326;POINT(${p.location.longitude} ${p.location.latitude})`,
        radius_m: RADIUS[category],
        address: p.formattedAddress ?? null,
        updated_at: new Date().toISOString(),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length > 0) {
    const { error } = await adminClient().from('venues').upsert(rows, { onConflict: 'place_provider_id' });
    if (error) return json({ error: error.message }, 500);
  }

  return json({ synced: rows.length });
});
