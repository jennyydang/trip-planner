// Geocoding via OpenStreetMap Nominatim (https://nominatim.org/release-docs/latest/api/Overview/).
// Usage policy: max 1 request/second, so callers debounce and we serialize requests here.
const BASE = 'https://nominatim.openstreetmap.org';

// The artifact build (VITE_OFFLINE=1) can't reach Nominatim, so it searches a
// bundled city list instead.
export const OFFLINE = import.meta.env.VITE_OFFLINE === '1';
const offline = () => import('./offlineGeo.js');

let queue = Promise.resolve();
let last = 0;

function throttled(url, signal) {
  const run = async () => {
    const wait = Math.max(0, last + 1000 - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(url, { signal, headers: { 'Accept-Language': navigator.language || 'en' } });
    if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
    return res.json();
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

function normalize(r) {
  const [s, n, w, e] = (r.boundingbox || []).map(Number);
  return {
    name: r.name || r.display_name.split(',')[0],
    displayName: r.display_name,
    lat: Number(r.lat),
    lon: Number(r.lon),
    bbox: r.boundingbox ? [[s, w], [n, e]] : null,
    type: r.type,
  };
}

/** Search for a city / region / country to base a trip on. */
export async function searchLocations(q, signal) {
  if (OFFLINE) return (await offline()).searchLocations(q);
  const url = `${BASE}/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`;
  return (await throttled(url, signal)).map(normalize);
}

const viewbox = (near) => {
  if (!near?.bbox) return '';
  const [[s, w], [n, e]] = near.bbox;
  return `&viewbox=${w},${n},${e},${s}`;
};

/**
 * How place search works in this build:
 * "live"   Nominatim, as you type (normal build)
 * "claude" ask Claude, on submit (artifact build, when the viewer allows it)
 * "towns"  bundled town list only (artifact build without Claude)
 */
export async function placeSearchMode() {
  if (!OFFLINE) return 'live';
  const { getSample } = await import('./claudePlaces.js');
  return (await getSample()) ? 'claude' : 'towns';
}

/** Search for places (landmarks, stores, museums, addresses…), biased to the trip's area. */
export async function searchPlaces(q, near, signal) {
  if (OFFLINE) {
    if ((await placeSearchMode()) === 'claude') {
      const { askClaudeForPlaces } = await import('./claudePlaces.js');
      return askClaudeForPlaces(q, near, 'search');
    }
    return (await offline()).searchPlaces(q, near?.bbox);
  }
  const url = `${BASE}/search?format=jsonv2&limit=8&q=${encodeURIComponent(q)}${viewbox(near)}`;
  return (await throttled(url, signal)).map(normalize);
}

/** Best single location for a typed address or place name, or null. */
export async function geocodeAddress(text, near, signal) {
  if (OFFLINE) {
    if ((await placeSearchMode()) === 'claude') {
      const { askClaudeForPlaces } = await import('./claudePlaces.js');
      return (await askClaudeForPlaces(text, near, 'address'))[0] || null;
    }
    return null;
  }
  const url = `${BASE}/search?format=jsonv2&limit=1&q=${encodeURIComponent(text)}${viewbox(near)}`;
  const [r] = await throttled(url, signal);
  return r ? normalize(r) : null;
}

export async function reverseGeocode(lat, lon, signal) {
  if (OFFLINE) return (await offline()).reverseGeocode(lat, lon);
  const url = `${BASE}/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lon}`;
  const r = await throttled(url, signal);
  if (!r || r.error) return null;
  return normalize(r);
}
