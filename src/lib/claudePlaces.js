// Place search through Claude, for the artifact build. Hosted as a Claude
// artifact, the page can't reach Nominatim, but it can ask Claude through the
// artifact runtime's `sample` capability (window.claude.use('sample')).
// Elsewhere window.claude doesn't exist and this resolves to null.

let samplePromise;
export function getSample() {
  if (typeof window === 'undefined' || !window.claude?.use) return Promise.resolve(null);
  samplePromise ??= Promise.race([
    window.claude.use('sample').catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 15000)),
  ]);
  return samplePromise;
}

const clean = (s, max = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * mode "search": places matching a name/kind ("Times Square", "Uniqlo", "museum").
 * mode "address": the single best location for an address or place name.
 */
export async function askClaudeForPlaces(query, near, mode = 'search') {
  const sample = await getSample();
  if (!sample) throw Object.assign(new Error('Claude is not available here'), { code: 'unavailable' });
  const where = near
    ? `The trip is to ${near.displayName || near.name} (around latitude ${near.lat.toFixed(4)}, longitude ${near.lon.toFixed(4)}).`
    : '';
  const task =
    mode === 'address'
      ? `Find the location of this address or place: "${clean(query)}". Return at most 1 result.`
      : `The traveler searched for: "${clean(query)}". List up to 5 real places that match, closest to the trip destination first. ` +
        `If it is a chain or a kind of place (a store brand, "ramen", "museum"), list real locations of it near the destination. ` +
        `If it names a landmark, bridge, square, park, museum, venue or neighborhood, return that place.`;
  const prompt =
    `You are the geocoder in a trip planning app. ${where}\n${task}\n` +
    `Only include places you are confident exist; never invent one. Give coordinates as precise as you know them (5 decimals).\n` +
    `Reply with JSON only, no prose, in this shape:\n` +
    `{"results":[{"name":"Times Square","address":"Manhattan, New York, NY 10036, USA","lat":40.758,"lon":-73.9855,"kind":"square"}]}\n` +
    `If you know no matching place, reply {"results":[]}.`;
  let value;
  try {
    value = await sample.json(prompt, { modelTier: 'default' });
  } catch (e) {
    if (e?.code === 'not_granted' || e?.code === 'rate_limited') throw e;
    // fall back to plain text and pull the JSON out of it
    const { text } = await sample(prompt, { modelTier: 'default' });
    const m = String(text || '').match(/\{[\s\S]*\}/);
    value = m ? JSON.parse(m[0]) : null;
  }
  const list = Array.isArray(value?.results) ? value.results : Array.isArray(value) ? value : [];
  return list
    .map((r) => ({ name: clean(r.name, 120), address: clean(r.address), lat: Number(r.lat), lon: Number(r.lon), kind: clean(r.kind, 40) }))
    .filter((r) => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lon) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180)
    .slice(0, mode === 'address' ? 1 : 5)
    .map((r) => ({
      name: r.name,
      displayName: r.address || r.name,
      lat: r.lat,
      lon: r.lon,
      bbox: null,
      type: r.kind,
      approx: true, // from Claude's knowledge, not a map database: the pin can be dragged to fix it
    }));
}
