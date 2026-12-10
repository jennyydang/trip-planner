// Offline geocoding for the artifact build (VITE_OFFLINE=1), where Nominatim
// can't be reached. Uses the bundled GeoNames city list (towns of 5,000+ people)
// written by scripts/build-offline-geo.mjs.

let citiesPromise;
export function loadCities() {
  citiesPromise ??= fetch(new URL('geo/cities.json', document.baseURI))
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load city data (${r.status})`);
      return r.json();
    })
    .then(({ countries, cities }) =>
      cities.map(([name, cc, lat, lon, pop]) => ({
        name,
        country: countries[cc] || cc,
        lat,
        lon,
        pop,
        key: fold(name),
      }))
    )
    .catch((e) => {
      citiesPromise = undefined;
      throw e;
    });
  return citiesPromise;
}

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function toResult(c, type = 'city') {
  // A rough box around the town, bigger for bigger places.
  const r = 0.03 + Math.sqrt(c.pop) / 10000;
  const rLon = r / Math.max(0.2, Math.cos((c.lat * Math.PI) / 180));
  return {
    name: c.name,
    displayName: `${c.name}, ${c.country}`,
    lat: c.lat,
    lon: c.lon,
    bbox: [
      [c.lat - r, c.lon - rLon],
      [c.lat + r, c.lon + rLon],
    ],
    type,
  };
}

function matches(cities, q) {
  const k = fold(q.trim());
  if (!k) return [];
  const starts = [];
  const contains = [];
  for (const c of cities) {
    if (c.key.startsWith(k)) starts.push(c);
    else if (c.key.includes(k)) contains.push(c);
  }
  return [...starts, ...contains]; // each already sorted by population
}

export async function searchLocations(q) {
  return matches(await loadCities(), q).slice(0, 6).map((c) => toResult(c));
}

/** Towns matching the query, nearest to the trip first. */
export async function searchPlaces(q, bbox) {
  const found = matches(await loadCities(), q);
  if (!bbox) return found.slice(0, 8).map((c) => toResult(c, 'town'));
  const lat = (bbox[0][0] + bbox[1][0]) / 2;
  const lon = (bbox[0][1] + bbox[1][1]) / 2;
  return found
    .map((c) => [distKm(lat, lon, c.lat, c.lon), c])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 8)
    .map(([, c]) => toResult(c, 'town'));
}

export async function reverseGeocode(lat, lon) {
  const cities = await loadCities();
  let best = null;
  let bestD = Infinity;
  for (const c of cities) {
    if (Math.abs(c.lat - lat) > 1 || Math.abs(c.lon - lon) > 1.5) continue;
    const d = distKm(lat, lon, c.lat, c.lon);
    if (d < bestD) [best, bestD] = [c, d];
  }
  if (!best) return null;
  return {
    name: null,
    displayName: bestD < 2 ? `${best.name}, ${best.country}` : `${Math.round(bestD)} km from ${best.name}, ${best.country}`,
    lat,
    lon,
    bbox: null,
  };
}

function distKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
