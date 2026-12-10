import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/*
 * App state lives in localStorage so it survives reloads, and is synced across
 * browser tabs via the `storage` event. Each trip keeps its own list of
 * travelers; "you" pick which traveler you are acting as, and every place
 * records who added it.
 *
 * Shape:
 * {
 *   users: [{ id, name, color }],
 *   currentUserId,
 *   trips: [{
 *     id, name, startDate, endDate, createdAt, createdBy,
 *     location: { name, displayName, lat, lon, bbox },
 *     memberIds: [userId],
 *     places: [{ id, name, address, lat, lon, category, notes, addedBy, createdAt,
 *                refs: [{ id, kind: 'link' | 'image', url }],  // url is a data: URL for photos
 *                approx }]  // true when the location came from Claude, not a map database
 *   }]
 * }
 */

const STORAGE_KEY = 'trip-planner:v1';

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

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 12);

function initialState() {
  const me = { id: uid(), name: 'You', color: MEMBER_COLORS[0] };
  return { users: [me], currentUserId: me.id, trips: [] };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.users) && s.users.length && Array.isArray(s.trips)) return s;
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return initialState();
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [state, setState] = useState(load);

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

  // Live-sync edits made in other tabs/windows.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const next = JSON.parse(e.newValue);
          // keep this tab's "acting as" selection
          setState((prev) => ({
            ...next,
            currentUserId: next.users.some((u) => u.id === prev.currentUserId)
              ? prev.currentUserId
              : next.currentUserId,
          }));
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const updateTrip = useCallback((tripId, fn) => {
    setState((s) => ({ ...s, trips: s.trips.map((t) => (t.id === tripId ? fn(t) : t)) }));
  }, []);

  const actions = useMemo(
    () => ({
      setCurrentUser: (id) => setState((s) => ({ ...s, currentUserId: id })),

      renameUser: (id, name) =>
        setState((s) => ({ ...s, users: s.users.map((u) => (u.id === id ? { ...u, name } : u)) })),

      createTrip: ({ name, location, startDate, endDate }) => {
        const id = uid();
        setState((s) => ({
          ...s,
          trips: [
            {
              id,
              name,
              location,
              startDate: startDate || '',
              endDate: endDate || '',
              createdAt: Date.now(),
              createdBy: s.currentUserId,
              memberIds: [s.currentUserId],
              places: [],
            },
            ...s.trips,
          ],
        }));
        return id;
      },

      deleteTrip: (tripId) => setState((s) => ({ ...s, trips: s.trips.filter((t) => t.id !== tripId) })),

      /** Add a traveler by name: reuses an existing profile with the same name. */
      addMember: (tripId, rawName) => {
        const name = rawName.trim();
        if (!name) return;
        setState((s) => {
          let user = s.users.find((u) => u.name.toLowerCase() === name.toLowerCase());
          let users = s.users;
          if (!user) {
            user = { id: uid(), name, color: MEMBER_COLORS[s.users.length % MEMBER_COLORS.length] };
            users = [...s.users, user];
          }
          return {
            ...s,
            users,
            trips: s.trips.map((t) =>
              t.id === tripId && !t.memberIds.includes(user.id)
                ? { ...t, memberIds: [...t.memberIds, user.id] }
                : t
            ),
          };
        });
      },

      removeMember: (tripId, userId) =>
        updateTrip(tripId, (t) => ({ ...t, memberIds: t.memberIds.filter((m) => m !== userId) })),

      addPlace: (tripId, place) => {
        const id = uid();
        setState((s) => ({
          ...s,
          trips: s.trips.map((t) =>
            t.id === tripId
              ? {
                  ...t,
                  // whoever adds a place is on the trip
                  memberIds: t.memberIds.includes(s.currentUserId)
                    ? t.memberIds
                    : [...t.memberIds, s.currentUserId],
                  places: [
                    ...t.places,
                    { category: 'sight', notes: '', refs: [], ...place, id, addedBy: s.currentUserId, createdAt: Date.now() },
                  ],
                }
              : t
          ),
        }));
        return id;
      },

      updatePlace: (tripId, placeId, patch) =>
        updateTrip(tripId, (t) => ({
          ...t,
          places: t.places.map((p) => (p.id === placeId ? { ...p, ...patch } : p)),
        })),

      removePlace: (tripId, placeId) =>
        updateTrip(tripId, (t) => ({ ...t, places: t.places.filter((p) => p.id !== placeId) })),
    }),
    [updateTrip]
  );

  const value = useMemo(() => {
    const usersById = Object.fromEntries(state.users.map((u) => [u.id, u]));
    return { ...state, usersById, currentUser: usersById[state.currentUserId], saveError, ...actions };
  }, [state, actions, saveError]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}

/** Tiny hash router: #/ and #/trips/:id */
export function useRoute() {
  const parse = () => {
    const m = window.location.hash.match(/^#\/trips\/([^/]+)/);
    return m ? { page: 'trip', tripId: m[1] } : { page: 'home' };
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
