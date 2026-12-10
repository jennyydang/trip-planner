// Geocoding via OpenStreetMap Nominatim (https://nominatim.org/release-docs/latest/api/Overview/).
// Usage policy: max 1 request/second, so callers debounce and we serialize requests here.
const BASE = 'https://nominatim.openstreetmap.org';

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
  const url = `${BASE}/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`;
  return (await throttled(url, signal)).map(normalize);
}

/** Search for points of interest, biased (but not limited) to the trip's area. */
export async function searchPlaces(q, bbox, signal) {
  let url = `${BASE}/search?format=jsonv2&limit=8&q=${encodeURIComponent(q)}`;
  if (bbox) {
    const [[s, w], [n, e]] = bbox;
    url += `&viewbox=${w},${n},${e},${s}`;
  }
  return (await throttled(url, signal)).map(normalize);
}

export async function reverseGeocode(lat, lon, signal) {
  const url = `${BASE}/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lon}`;
  const r = await throttled(url, signal);
  if (!r || r.error) return null;
  return normalize(r);
}
