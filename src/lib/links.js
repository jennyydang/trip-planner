/** Normalize what someone pasted into an https link, or null if it isn't one. */
export function toLink(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.href;
  } catch {
    return null;
  }
}

const SITES = [
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$/, 'Google'],
  [/(^|\.)yelp\.[a-z.]+$/, 'Yelp'],
  [/(^|\.)tripadvisor\.[a-z.]+$/, 'Tripadvisor'],
];

/** "TikTok", "Instagram", … or the bare host name. */
export function linkLabel(href) {
  try {
    const host = new URL(href).hostname.replace(/^www\./, '');
    return SITES.find(([re]) => re.test(host))?.[1] || host;
  } catch {
    return 'Link';
  }
}

export const mapsLink = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;

/** Directions for a whole day in Google Maps, through every stop in order. */
export function dayDirectionsLink(stops, mode = 'walk') {
  if (!stops.length) return null;
  const ll = (p) => `${p.lat},${p.lon}`;
  const params = new URLSearchParams({ api: '1', destination: ll(stops.at(-1)), travelmode: mode === 'drive' ? 'driving' : 'walking' });
  if (stops.length > 1) params.set('origin', ll(stops[0]));
  if (stops.length > 2) params.set('waypoints', stops.slice(1, -1).map(ll).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}
