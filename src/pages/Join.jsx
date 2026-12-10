import { useEffect, useState } from 'react';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { navigate, useStore } from '../lib/store.jsx';
import { formatDateRange } from '../lib/format.js';
import { AvatarStack } from '../components/Avatar.jsx';

/** Opened from an invite link: load the shared trip, ask your name, and join. */
export function Join({ tripId }) {
  const { trips, me, meId, sync, online, followTrip, joinTrip } = useStore();
  const trip = trips.find((t) => t.id === tripId);
  const [name, setName] = useState(me?.name === 'You' ? '' : me?.name || '');
  const loaded = sync.loaded[tripId];

  useEffect(() => {
    if (sync.enabled) followTrip(tripId);
  }, [tripId, sync.enabled, followTrip]);

  // already on this trip: go straight to it
  useEffect(() => {
    if (trip?.memberIds.includes(meId)) navigate(`/trips/${tripId}`);
  }, [trip, meId, tripId]);

  let body;
  if (!sync.enabled) {
    body = (
      <>
        <h2 className="text-lg font-semibold">Sharing isn’t switched on yet</h2>
        <p className="mt-1 text-sm text-gray-500">This copy of the app keeps trips on each phone, so it can’t open shared trips.</p>
      </>
    );
  } else if (!trip && !loaded) {
    body = <p className="text-sm text-gray-500">{online ? 'Opening the trip…' : 'You’re offline. Connect to open this trip.'}</p>;
  } else if (!trip) {
    body = (
      <>
        <h2 className="text-lg font-semibold">Trip not found</h2>
        <p className="mt-1 text-sm text-gray-500">The link may be wrong, or the trip was deleted.</p>
      </>
    );
  } else {
    body = (
      <form
        className="space-y-5 text-left"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          joinTrip(tripId, name);
          navigate(`/trips/${tripId}`);
        }}
      >
        <div className="text-center">
          <p className="text-sm text-gray-500">You’re invited to</p>
          <h2 className="mt-1 text-xl font-semibold">{trip.name}</h2>
          <p className="mt-1 flex items-center justify-center gap-1 text-sm text-gray-500">
            <MapPinIcon className="h-4 w-4" /> {trip.location.name} · {formatDateRange(trip.startDate, trip.endDate)}
          </p>
          <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-500">
            <AvatarStack users={trip.members} /> {trip.members.map((m) => m.name).join(', ')}
          </div>
        </div>
        <div>
          <label htmlFor="join-name" className="mb-1.5 block text-sm font-medium text-gray-600 dark:text-gray-300">
            Your name
          </label>
          <input
            id="join-name"
            className="fluid-input"
            placeholder="So the group knows who added what"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            enterKeyHint="go"
            autoFocus
          />
        </div>
        <button
          type="submit"
          disabled={!name.trim()}
          className="min-h-[48px] w-full rounded-xl bg-primary-500 text-base font-semibold text-white shadow-sm disabled:bg-gray-200 disabled:text-gray-500"
        >
          Join trip
        </button>
      </form>
    );
  }

  return <div className="card mx-auto mt-4 max-w-md px-6 py-10 text-center">{body}</div>;
}
