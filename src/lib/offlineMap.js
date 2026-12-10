// "Save map for offline": download the map tiles around a trip's places into
// the same cache the service worker serves tiles from (see vite.config.js), so
// the map still shows streets with no signal.

export const TILE_CACHE = 'map-tiles';
const SUBDOMAINS = 'abcd';
const MAX_TILES = 1500;

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

// same URL Leaflet builds, so the cached tiles match what the map asks for
export function tileUrl(z, x, y) {
  const s = SUBDOMAINS[Math.abs(x + y) % SUBDOMAINS.length];
  const r = window.devicePixelRatio > 1 ? '@2x' : '';
  return `https://${s}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}${r}.png`;
}

/** The area worth saving: around the trip's places, or the destination if there are none. */
export function tripBounds(trip) {
  const pts = trip.places.map((p) => [p.lat, p.lon]);
  if (pts.length) {
    let [s, w, n, e] = [90, 180, -90, -180];
    for (const [la, lo] of pts) {
      s = Math.min(s, la);
      n = Math.max(n, la);
      w = Math.min(w, lo);
      e = Math.max(e, lo);
    }
    const pad = 0.01; // ~1 km around the outermost places
    return [[s - pad, w - pad], [n + pad, e + pad]];
  }
  if (trip.location.bbox) return trip.location.bbox;
  const { lat, lon } = trip.location;
  return [[lat - 0.05, lon - 0.07], [lat + 0.05, lon + 0.07]];
}

/** Tiles to fetch: every zoom from the overview down to street level, as far as the budget allows. */
export function planTiles(bounds, maxZoom = 17) {
  const [[s, w], [n, e]] = bounds;
  const tiles = [];
  for (let z = 10; z <= maxZoom; z++) {
    const x0 = lon2x(w, z), x1 = lon2x(e, z), y0 = lat2y(n, z), y1 = lat2y(s, z);
    const count = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (tiles.length + count > MAX_TILES) break;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push([z, x, y]);
  }
  return tiles;
}

export const canSaveOffline = () => typeof caches !== 'undefined';

/** Download tiles; `onProgress(done, total)`. Resolves to the deepest zoom saved. */
export async function saveTripOffline(trip, onProgress, signal) {
  const tiles = planTiles(tripBounds(trip));
  const cache = await caches.open(TILE_CACHE);
  let done = 0;
  let failed = 0;
  const queue = [...tiles];
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) return;
      const [z, x, y] = queue.shift();
      const url = tileUrl(z, x, y);
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: 'cors', signal });
          if (res.ok) await cache.put(url, res);
          else failed++;
        }
      } catch {
        failed++;
      }
      onProgress?.(++done, tiles.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed > tiles.length / 2) throw new Error('Could not download the map. Check your connection and try again.');
  return { tiles: tiles.length, maxZoom: tiles.at(-1)?.[0] };
}
