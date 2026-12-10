/*
 * Shared trips sync through Supabase (free tier). The app works fully without
 * it: trips just stay on this device. Keys come from the Vercel ↔ Supabase
 * integration at build time (see vite.config.js); the database itself is set
 * up by scripts/setup-db.mjs with supabase/schema.sql.
 *
 * The table is only reachable through two functions, trip_pull and trip_push,
 * that need the trip's id. A trip id is a long random string, so the invite
 * link is the key to the trip. After a push we broadcast "changed" on the
 * trip's channel so everyone else pulls right away.
 */
/* global __SUPABASE_URL__, __SUPABASE_KEY__ */
import { OFFLINE } from './geocode.js';

const URL = typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__ : '';
const KEY = typeof __SUPABASE_KEY__ === 'string' ? __SUPABASE_KEY__ : '';

export const SYNC_ENABLED = Boolean(URL && KEY && !OFFLINE);

let clientPromise;
function client() {
  clientPromise ||= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  );
  return clientPromise;
}

const strip = ({ key, kind, id, data, deleted, t, by }) => ({ key, kind, id, data, deleted, t, by });

export async function pushItems(tripId, items) {
  const c = await client();
  const { data, error } = await c.rpc('trip_push', { p_trip: tripId, p_items: items.map(strip) });
  if (error) throw error;
  return data;
}

/** Items changed since `since` (a server sequence number), oldest first. */
export async function pullItems(tripId, since = 0) {
  const c = await client();
  const { data, error } = await c.rpc('trip_pull', { p_trip: tripId, p_since: since });
  if (error) throw error;
  return (data || []).map((r) => ({
    key: r.key,
    kind: r.kind,
    id: r.item_id,
    data: r.data,
    deleted: r.deleted,
    t: Number(r.t),
    by: r.by,
    seq: Number(r.seq),
  }));
}

/** Listen for "changed" pings on a trip. Returns { notify, close }. */
export function subscribeTrip(tripId, onChange) {
  let channel = null;
  let closed = false;
  client().then((c) => {
    if (closed) return;
    channel = c.channel(`trip-${tripId}`, { config: { broadcast: { self: false } } });
    channel.on('broadcast', { event: 'changed' }, () => onChange()).subscribe();
  });
  return {
    notify: () => channel?.send({ type: 'broadcast', event: 'changed', payload: {} }).catch(() => {}),
    close: () => {
      closed = true;
      if (channel) client().then((c) => c.removeChannel(channel));
    },
  };
}
