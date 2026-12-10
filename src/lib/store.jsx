import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildTrip, itemKey, makeItem, migrateTrip, newer } from './items.js';
import { SYNC_ENABLED, pullItems, pushItems, subscribeTrip } from './sync.js';

/*
 * App state lives in localStorage so it survives reloads and works offline.
 * Each trip is a set of small items (see items.js). Changes are queued in
 * `pending` and, when sharing is set up (sync.js), pushed to the server and
 * pulled by everyone else on the trip. Without a server everything still works
 * on this device.
 *
 * Shape:
 * {
 *   v: 2,
 *   meId,                      // the traveler this device belongs to
 *   currentUserId,             // who you're "acting as" (defaults to you)
 *   users: [{ id, name, color }],   // people added on this device
 *   trips: { [tripId]: { [itemKey]: item } },
 *   pending: { [tripId]: [itemKey] },   // changed here, not yet on the server
 *   cursors: { [tripId]: seq },         // last server change we've seen
 * }
 */

const STORAGE_KEY = 'trip-planner:v2';
const LEGACY_KEY = 'trip-planner:v1';

export const MEMBER_COLORS = [
  '#0ea5e9', '#f43f5e', '#10b981', '#f59e0b', '#8b5cf6',
  '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16',
];

export const CATEGORIES = [
  { id: 'sight', label: 'Sight', emoji: '🏛️' },
  { id: 'food', label: 'Food', emoji: '🍜' },
  { id: 'drinks', label: 'Café & drinks', emoji: '☕' },
  { id: 'stay', label: 'Stay', emoji: '🛏️' },
  { id: 'activity', label: 'Activity', emoji: '🎟️' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️' },
  { id: 'other', label: 'Other', emoji: '📍' },
];
export const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES.at(-1);

export const PRIORITIES = [
  { id: 'must', label: 'Must-do', short: 'Must', emoji: '⭐' },
  { id: 'maybe', label: 'Maybe', short: 'Maybe', emoji: '🤔' },
];
export const priorityOf = (id) => PRIORITIES.find((p) => p.id === id) || null;

const randomHex = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2))), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, n);
export const uid = () => randomHex(12);
// trip ids double as the invite secret, so make them long
const tripUid = () => randomHex(22);

function initialState() {
  const me = { id: uid(), name: 'You', color: MEMBER_COLORS[0] };
  return { v: 2, meId: me.id, currentUserId: me.id, users: [me], trips: {}, pending: {}, cursors: {} };
}

function fromLegacy(old) {
  const usersById = Object.fromEntries(old.users.map((u) => [u.id, u]));
  const trips = {};
  const pending = {};
  for (const t of old.trips) {
    trips[t.id] = migrateTrip(t, usersById);
    pending[t.id] = Object.keys(trips[t.id]);
  }
  const meId = old.users[0].id;
  return { v: 2, meId, currentUserId: old.currentUserId || meId, users: old.users, trips, pending, cursors: {} };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s?.v === 2 && s.users?.length && s.trips) return { pending: {}, cursors: {}, ...s };
    }
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const s = JSON.parse(legacy);
      if (s && Array.isArray(s.users) && s.users.length && Array.isArray(s.trips)) return fromLegacy(s);
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return initialState();
}

/** Put items into a trip and queue them for the server. */
function putItems(s, tripId, items) {
  const trip = { ...(s.trips[tripId] || {}) };
  for (const it of items) trip[it.key] = it;
  const queued = new Set(s.pending[tripId] || []);
  items.forEach((it) => queued.add(it.key));
  return { ...s, trips: { ...s.trips, [tripId]: trip }, pending: { ...s.pending, [tripId]: [...queued] } };
}

function applyRemote(s, tripId, rows) {
  if (!s.trips[tripId]) return s;
  const trip = { ...s.trips[tripId] };
  let cursor = s.cursors[tripId] || 0;
  let changed = false;
  for (const { seq, ...row } of rows) {
    cursor = Math.max(cursor, seq);
    if (newer(trip[row.key], row)) {
      trip[row.key] = row;
      changed = true;
    }
  }
  return {
    ...s,
    trips: changed ? { ...s.trips, [tripId]: trip } : s.trips,
    cursors: { ...s.cursors, [tripId]: cursor },
  };
}

function markPushed(s, tripId, sent) {
  const sentT = Object.fromEntries(sent.map((i) => [i.key, i.t]));
  const left = (s.pending[tripId] || []).filter((k) => s.trips[tripId]?.[k]?.t !== sentT[k]);
  return { ...s, pending: { ...s.pending, [tripId]: left } };
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** Push local changes and pull everyone else's, for every trip on this device. */
function useSyncEngine(state, setState, online) {
  const ref = useRef(state);
  ref.current = state;
  const subs = useRef({});
  const pushing = useRef(false);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState({});

  const pull = useCallback(
    async (tripId) => {
      if (!SYNC_ENABLED) return;
      try {
        const rows = await pullItems(tripId, ref.current.cursors[tripId] || 0);
        if (rows.length) setState((s) => applyRemote(s, tripId, rows));
        setError(null);
      } catch (e) {
        setError(e);
      } finally {
        setLoaded((l) => (l[tripId] ? l : { ...l, [tripId]: true }));
      }
    },
    [setState]
  );

  const pullAll = useCallback(() => Object.keys(ref.current.trips).forEach(pull), [pull]);

  const push = useCallback(async () => {
    if (!SYNC_ENABLED || pushing.current || !navigator.onLine) return;
    pushing.current = true;
    try {
      for (const [tripId, keys] of Object.entries(ref.current.pending)) {
        const items = keys.map((k) => ref.current.trips[tripId]?.[k]).filter(Boolean);
        if (!items.length) continue;
        await pushItems(tripId, items);
        setState((s) => markPushed(s, tripId, items));
        subs.current[tripId]?.notify();
      }
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      pushing.current = false;
    }
  }, [setState]);

  // one live channel per trip
  const tripIds = Object.keys(state.trips).sort().join(',');
  useEffect(() => {
    if (!SYNC_ENABLED) return;
    const ids = tripIds ? tripIds.split(',') : [];
    for (const id of ids) {
      if (!subs.current[id]) {
        subs.current[id] = subscribeTrip(id, () => pull(id));
        pull(id);
      }
    }
    for (const id of Object.keys(subs.current)) {
      if (!ids.includes(id)) {
        subs.current[id].close();
        delete subs.current[id];
      }
    }
  }, [tripIds, pull]);
  useEffect(() => () => Object.values(subs.current).forEach((s) => s.close()), []);

  // push soon after each change
  const pendingCount = Object.values(state.pending).reduce((n, k) => n + k.length, 0);
  useEffect(() => {
    if (!SYNC_ENABLED || !pendingCount || !online) return;
    const t = setTimeout(push, 400);
    return () => clearTimeout(t);
  }, [state.pending, pendingCount, online, push]);

  // catch up when coming back online or to the app, and every 30s while open
  useEffect(() => {
    if (!SYNC_ENABLED) return;
    if (online) {
      pullAll();
      push();
    }
    const onVisible = () => document.visibilityState === 'visible' && navigator.onLine && (pullAll(), push());
    document.addEventListener('visibilitychange', onVisible);
    const iv = setInterval(() => document.visibilityState === 'visible' && navigator.onLine && (pullAll(), push()), 30000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(iv);
    };
  }, [online, pullAll, push]);

  let status = 'local';
  if (SYNC_ENABLED) status = !online ? 'offline' : error ? 'error' : pendingCount ? 'syncing' : 'synced';
  return { status, pendingCount, loaded, pull };
}

const StoreContext = createContext(null);
const tripCache = new WeakMap();
const derive = (id, items) => {
  if (!tripCache.has(items)) tripCache.set(items, buildTrip(id, items));
  return tripCache.get(items);
};

export function StoreProvider({ children }) {
  const [state, setState] = useState(load);
  const online = useOnline();
  const sync = useSyncEngine(state, setState, online);

  // Photos make the saved state big; if the browser's storage is full, say so
  // instead of silently losing changes.
  const [saveError, setSaveError] = useState(0);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setSaveError((n) => n + 1);
    }
  }, [state]);

  // Live-sync edits made in other tabs/windows of this browser.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const next = JSON.parse(e.newValue);
          setState((prev) => ({ ...next, currentUserId: prev.currentUserId }));
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const actions = useMemo(() => {
    const items = (s, tripId) => s.trips[tripId] || {};
    const get = (s, tripId, kind, id) => items(s, tripId)[itemKey(kind, id)];
    const put = (tripId, kind, id, data, deleted = false) =>
      setState((s) => putItems(s, tripId, [makeItem(kind, id, data, s.currentUserId, deleted)]));
    const patch = (tripId, kind, id, fn) =>
      setState((s) => {
        const cur = get(s, tripId, kind, id);
        if (!cur || cur.deleted) return s;
        return putItems(s, tripId, [makeItem(kind, id, fn(cur.data), s.currentUserId)]);
      });
    const memberOf = (s, tripId, userId) => {
      const m = get(s, tripId, 'member', userId);
      return m && !m.deleted ? m : null;
    };
    const ensureMember = (s, tripId, user) =>
      memberOf(s, tripId, user.id)
        ? s
        : putItems(s, tripId, [makeItem('member', user.id, { name: user.name, color: user.color, joinedAt: Date.now() }, user.id)]);
    const userIn = (s, id) =>
      s.users.find((u) => u.id === id) ||
      Object.values(s.trips)
        .map((t) => t[itemKey('member', id)])
        .filter(Boolean)
        .map((m) => ({ id, name: m.data.name, color: m.data.color }))[0];

    return {
      setCurrentUser: (id) => setState((s) => ({ ...s, currentUserId: id })),

      renameUser: (id, rawName) => {
        const name = rawName.trim();
        if (!name) return;
        setState((s) => {
          const known = userIn(s, id) || { id, color: MEMBER_COLORS[0] };
          const users = s.users.some((u) => u.id === id)
            ? s.users.map((u) => (u.id === id ? { ...u, name } : u))
            : [...s.users, { ...known, name }];
          let next = { ...s, users };
          for (const tripId of Object.keys(s.trips)) {
            const m = memberOf(s, tripId, id);
            if (m) next = putItems(next, tripId, [makeItem('member', id, { ...m.data, name }, s.currentUserId)]);
          }
          return next;
        });
      },

      createTrip: ({ name, location, startDate, endDate }) => {
        const id = tripUid();
        setState((s) => {
          const me = userIn(s, s.currentUserId) || s.users[0];
          const now = Date.now();
          return putItems(s, id, [
            makeItem(
              'trip',
              id,
              { name, location, startDate: startDate || '', endDate: endDate || '', createdAt: now, createdBy: s.currentUserId, extraDays: 0 },
              s.currentUserId
            ),
            makeItem('member', me.id, { name: me.name, color: me.color, joinedAt: now }, me.id),
          ]);
        });
        return id;
      },

      updateTrip: (tripId, p) => patch(tripId, 'trip', tripId, (d) => ({ ...d, ...p })),

      deleteTrip: (tripId) => put(tripId, 'trip', tripId, {}, true),

      /** Start following a shared trip from an invite link. */
      followTrip: (tripId) =>
        setState((s) => (s.trips[tripId] ? s : { ...s, trips: { ...s.trips, [tripId]: {} } })),

      /** Join a trip you've opened from a link, as yourself. */
      joinTrip: (tripId, rawName) =>
        setState((s) => {
          const name = rawName?.trim();
          const trip = buildTrip(tripId, items(s, tripId));
          let me = s.users.find((u) => u.id === s.meId);
          // don't wear the same color as someone already on the trip
          const taken = new Set((trip?.members || []).filter((m) => m.id !== me.id).map((m) => m.color));
          const color = taken.has(me.color) ? MEMBER_COLORS.find((c) => !taken.has(c)) || me.color : me.color;
          me = { ...me, name: name || me.name, color };
          const next = { ...s, currentUserId: me.id, users: s.users.map((u) => (u.id === me.id ? me : u)) };
          return putItems(next, tripId, [
            makeItem('member', me.id, { ...(memberOf(s, tripId, me.id)?.data || { joinedAt: Date.now() }), name: me.name, color: me.color }, me.id),
          ]);
        }),

      /** Add a traveler by name: reuses someone with the same name. */
      addMember: (tripId, rawName) => {
        const name = rawName.trim();
        if (!name) return;
        setState((s) => {
          const trip = buildTrip(tripId, items(s, tripId));
          const inTrip = trip?.members.find((m) => m.name.toLowerCase() === name.toLowerCase());
          if (inTrip) return s;
          let users = s.users;
          let user = users.find((u) => u.name.toLowerCase() === name.toLowerCase());
          if (!user) {
            const taken = new Set((trip?.members || []).map((m) => m.color));
            const color = MEMBER_COLORS.find((c) => !taken.has(c)) || MEMBER_COLORS[users.length % MEMBER_COLORS.length];
            user = { id: uid(), name, color };
            users = [...users, user];
          }
          return ensureMember({ ...s, users }, tripId, user);
        });
      },

      removeMember: (tripId, userId) =>
        setState((s) => {
          const m = memberOf(s, tripId, userId);
          return m ? putItems(s, tripId, [makeItem('member', userId, m.data, s.currentUserId, true)]) : s;
        }),

      addPlace: (tripId, place) => {
        const id = uid();
        setState((s) => {
          const next = ensureMember(s, tripId, userIn(s, s.currentUserId) || s.users[0]);
          const data = {
            category: 'sight', notes: '', refs: [], priority: '', hours: '', day: null, order: 0, visited: null,
            ...place, addedBy: s.currentUserId, createdAt: Date.now(),
          };
          return putItems(next, tripId, [makeItem('place', id, data, s.currentUserId)]);
        });
        return id;
      },

      updatePlace: (tripId, placeId, p) => patch(tripId, 'place', placeId, (d) => ({ ...d, ...p })),

      /** Update several places at once (e.g. reordering a day). `patches`: { [placeId]: patch } */
      updatePlaces: (tripId, patches) =>
        setState((s) => {
          const out = [];
          for (const [id, p] of Object.entries(patches)) {
            const cur = get(s, tripId, 'place', id);
            if (cur && !cur.deleted) out.push(makeItem('place', id, { ...cur.data, ...p }, s.currentUserId));
          }
          return out.length ? putItems(s, tripId, out) : s;
        }),

      removePlace: (tripId, placeId) =>
        setState((s) => {
          const cur = get(s, tripId, 'place', placeId);
          return cur ? putItems(s, tripId, [makeItem('place', placeId, cur.data, s.currentUserId, true)]) : s;
        }),

      toggleVote: (tripId, placeId) =>
        setState((s) => {
          const id = `${placeId}~${s.currentUserId}`;
          const cur = get(s, tripId, 'vote', id);
          const on = !(cur && !cur.deleted && cur.data?.on);
          return putItems(s, tripId, [makeItem('vote', id, { placeId, userId: s.currentUserId, on }, s.currentUserId)]);
        }),
    };
  }, []);

  const value = useMemo(() => {
    const trips = Object.entries(state.trips)
      .map(([id, items]) => derive(id, items))
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    // people from every trip, with the ones added on this device taking precedence
    const usersById = {};
    for (const t of trips) for (const m of t.members) usersById[m.id] = { id: m.id, name: m.name, color: m.color };
    for (const u of state.users) usersById[u.id] = u;
    const users = Object.values(usersById);
    const followed = (id) => id in state.trips;
    return {
      trips,
      users,
      usersById,
      meId: state.meId,
      me: usersById[state.meId],
      currentUserId: state.currentUserId,
      currentUser: usersById[state.currentUserId] || usersById[state.meId],
      saveError,
      online,
      sync: { enabled: SYNC_ENABLED, ...sync },
      followed,
      ...actions,
    };
  }, [state, actions, saveError, online, sync]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}

/** Tiny hash router: #/, #/trips/:id and #/join/:id (invite links) */
export function useRoute() {
  const parse = () => {
    const h = window.location.hash;
    let m = h.match(/^#\/trips\/([^/?]+)/);
    if (m) return { page: 'trip', tripId: m[1] };
    m = h.match(/^#\/join\/([^/?]+)/);
    if (m) return { page: 'join', tripId: m[1] };
    return { page: 'home' };
  };
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onHash = () => setRoute(parse());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export const navigate = (path) => {
  window.location.hash = path;
};

export const inviteLink = (tripId) => `${window.location.origin}${window.location.pathname}#/join/${tripId}`;
