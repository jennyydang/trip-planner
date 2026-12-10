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

// Place search uses Photon (https://photon.komoot.io), a free search-as-you-type
// geocoder over OpenStreetMap data: shops, museums, landmarks, squares, bridges,
// addresses. No API key. Results are biased toward the trip's destination.
const PHOTON = 'https://photon.komoot.io';
const PHOTON_LANGS = ['en', 'de', 'fr'];
const photonLang = () => {
  const l = (navigator.language || 'en').slice(0, 2);
  return PHOTON_LANGS.includes(l) ? l : 'en';
};

const titleCase = (s) => (s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');
const GENERIC = new Set(['yes', 'house', 'residential', 'building', 'street', 'city', 'town', 'village']);

function normalizePhoton(f) {
  const p = f.properties || {};
  const [lon, lat] = f.geometry?.coordinates || [];
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const where = [street, p.district || p.locality, p.city, p.state, p.country]
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i && v !== p.name);
  const kind = GENERIC.has(p.osm_value) ? '' : titleCase(p.osm_value);
  const name = p.name || street || p.city || where[0] || 'Unnamed place';
  return {
    name,
    displayName: [kind, where.join(', ')].filter(Boolean).join(' · '),
    address: where.join(', '),
    lat,
    lon,
    bbox: p.extent ? [[p.extent[3], p.extent[0]], [p.extent[1], p.extent[2]]] : null,
    type: p.osm_value,
    osm: p.osm_type && p.osm_id ? `${p.osm_type}${p.osm_id}` : '',
  };
}

async function photon(q, near, signal, limit = 8) {
  let url = `${PHOTON}/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=${photonLang()}`;
  if (near) url += `&lat=${near.lat}&lon=${near.lon}&zoom=12&location_bias_scale=0.2`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  return (data.features || []).map(normalizePhoton).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon));
}

/** Search for places (landmarks, stores, museums, addresses…), nearest to the trip first. */
export async function searchPlaces(q, near, signal) {
  if (OFFLINE) return (await offline()).searchPlaces(q, near?.bbox);
  return photon(q, near, signal);
}

/** Best single location for a typed address or place name, or null. */
export async function geocodeAddress(text, near, signal) {
  if (OFFLINE) return null;
  const [hit] = await photon(text, near, signal, 1);
  if (hit) return hit;
  // Nominatim is stricter about addresses; try it before giving up
  const vb = near?.bbox ? `&viewbox=${near.bbox[0][1]},${near.bbox[1][0]},${near.bbox[1][1]},${near.bbox[0][0]}` : '';
  const [r] = await throttled(`${BASE}/search?format=jsonv2&limit=1&q=${encodeURIComponent(text)}${vb}`, signal);
  return r ? normalize(r) : null;
}

export async function reverseGeocode(lat, lon, signal) {
  if (OFFLINE) return (await offline()).reverseGeocode(lat, lon);
  const url = `${BASE}/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lon}`;
  const r = await throttled(url, signal);
  if (!r || r.error) return null;
  return normalize(r);
}

/** Opening hours from OpenStreetMap for a place found by search (e.g. "N1234"), or ''. */
export async function lookupHours(osm, signal) {
  if (OFFLINE || !osm) return '';
  const [r] = await throttled(`${BASE}/lookup?format=jsonv2&extratags=1&osm_ids=${encodeURIComponent(osm)}`, signal);
  return r?.extratags?.opening_hours || '';
}
