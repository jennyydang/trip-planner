/*
 * A trip is stored as a bag of small "items", each saved and synced on its own,
 * so two people editing different things never overwrite each other:
 *
 *   trip:<tripId>          { name, location, startDate, endDate, createdAt, createdBy, extraDays }
 *   member:<userId>        { name, color, joinedAt }
 *   place:<placeId>        { name, address, lat, lon, category, notes, refs, approx, addedBy, createdAt,
 *                            day, order, priority: 'must'|'maybe'|'', hours, visited: {by, at}|null, osm }
 *   vote:<placeId>~<user>  { placeId, userId, on }
 *
 * Every item carries `t` (when it was last changed) and `deleted`. When two
 * copies of an item meet, the newer `t` wins.
 */

export const itemKey = (kind, id) => `${kind}:${id}`;

export function makeItem(kind, id, data, by, deleted = false) {
  return { key: itemKey(kind, id), kind, id, data, deleted, t: Date.now(), by };
}

/** Is `b` newer than `a`? Ties break on key order of `by` so every device agrees. */
export const newer = (a, b) => !a || b.t > a.t || (b.t === a.t && (b.by || '') > (a.by || ''));

/** Turn a trip's items into the trip object the UI uses, or null if it's gone / not loaded yet. */
export function buildTrip(tripId, items) {
  const head = items[itemKey('trip', tripId)];
  if (!head || head.deleted) return null;
  const members = [];
  const places = [];
  const votes = {};
  for (const it of Object.values(items)) {
    if (it.deleted) continue;
    if (it.kind === 'member') members.push({ id: it.id, ...it.data });
    else if (it.kind === 'place') places.push({ ...it.data, id: it.id });
    else if (it.kind === 'vote' && it.data?.on) (votes[it.data.placeId] ||= []).push(it.data.userId);
  }
  members.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  places.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  for (const p of places) p.votes = votes[p.id] || [];
  return {
    id: tripId,
    extraDays: 0,
    ...head.data,
    updatedAt: Math.max(...Object.values(items).map((i) => i.t)),
    members,
    memberIds: members.map((m) => m.id),
    places,
  };
}

/** Convert a v1 (single JSON blob) trip into items. */
export function migrateTrip(trip, usersById) {
  const by = trip.createdBy;
  const t = trip.createdAt || Date.now();
  const at = (kind, id, data) => ({ key: itemKey(kind, id), kind, id, data, deleted: false, t, by });
  const items = {};
  const put = (it) => (items[it.key] = it);
  put(
    at('trip', trip.id, {
      name: trip.name,
      location: trip.location,
      startDate: trip.startDate || '',
      endDate: trip.endDate || '',
      createdAt: trip.createdAt,
      createdBy: trip.createdBy,
    })
  );
  trip.memberIds.forEach((id, i) => {
    const u = usersById[id];
    if (u) put(at('member', id, { name: u.name, color: u.color, joinedAt: t + i }));
  });
  for (const p of trip.places) {
    const { id, ...rest } = p;
    put(at('place', id, { ...rest }));
  }
  return items;
}
