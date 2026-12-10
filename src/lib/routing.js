// Travel times between a day's stops. Uses the free OSRM servers run by the
// OpenStreetMap community (routing.openstreetmap.de, no key). If that can't be
// reached (offline, or it's busy), fall back to straight lines and an estimate.
import { OFFLINE } from './geocode.js';

const BASE = 'https://routing.openstreetmap.de';
const PROFILE = { walk: 'routed-foot', drive: 'routed-car' };
// straight-line speeds for the fallback, with a detour factor
const SPEED_KMH = { walk: 4.5, drive: 30 };
const DETOUR = 1.3;

export function haversineKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function estimate(stops, mode) {
  const legs = [];
  for (let i = 1; i < stops.length; i++) {
    const km = haversineKm(stops[i - 1], stops[i]) * DETOUR;
    legs.push({ meters: km * 1000, seconds: (km / SPEED_KMH[mode]) * 3600 });
  }
  return { legs, line: stops.map((s) => [s.lat, s.lon]), estimated: true };
}

const cache = new Map();

/** Route through `stops` ([{lat, lon}]). Resolves to { legs: [{meters, seconds}], line: [[lat, lon]], estimated }. */
export async function routeStops(stops, mode = 'walk', signal) {
  if (stops.length < 2) return { legs: [], line: [], estimated: false };
  const coords = stops.map((s) => `${s.lon.toFixed(5)},${s.lat.toFixed(5)}`).join(';');
  const key = `${mode}|${coords}`;
  if (cache.has(key)) return cache.get(key);
  if (OFFLINE || !navigator.onLine) return estimate(stops, mode);
  try {
    const res = await fetch(`${BASE}/${PROFILE[mode]}/route/v1/driving/${coords}?overview=full&geometries=geojson`, { signal });
    if (!res.ok) throw new Error(`Routing failed (${res.status})`);
    const data = await res.json();
    const route = data.routes?.[0];
    if (data.code !== 'Ok' || !route) throw new Error('No route');
    const out = {
      legs: route.legs.map((l) => ({ meters: l.distance, seconds: l.duration })),
      line: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
      estimated: false,
    };
    cache.set(key, out);
    return out;
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    return estimate(stops, mode);
  }
}

export function formatDuration(seconds) {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatDistance(meters) {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}
