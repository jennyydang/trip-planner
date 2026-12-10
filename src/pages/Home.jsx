import { Button } from '@fluid-design/fluid-ui';
import { CalendarDaysIcon, MapIcon, MapPinIcon, PlusIcon, UsersIcon } from '@heroicons/react/24/outline';
import { useStore } from '../lib/store.jsx';
import { daysUntil, formatDateRange } from '../lib/format.js';
import { AvatarStack } from '../components/Avatar.jsx';
import { StatCard } from '../components/StatCard.jsx';

function TripCard({ trip }) {
  const { usersById } = useStore();
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);
  const until = daysUntil(trip.startDate);
  return (
    <a
      href={`#/trips/${trip.id}`}
      className="card group flex flex-col overflow-hidden transition hocus:-translate-y-0.5 hocus:shadow-md hocus:ring-primary-300"
    >
      <div className="relative h-28 bg-gradient-to-br from-primary-400 to-primary-700">
        <div className="absolute inset-0 bg-grid-white/15" aria-hidden />
        <span className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          <MapPinIcon className="h-3.5 w-3.5" />
          {trip.location.name}
        </span>
        {until != null && until >= 0 && (
          <span className="absolute right-4 top-4 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-primary-700">
            {until === 0 ? 'Today!' : `in ${until} day${until === 1 ? '' : 's'}`}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-semibold text-gray-800 group-hover:text-primary-700 dark:text-gray-100">{trip.name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
            <CalendarDaysIcon className="h-3.5 w-3.5" />
            {formatDateRange(trip.startDate, trip.endDate)}
          </p>
        </div>
        <div className="mt-auto flex items-center justify-between">
          <AvatarStack users={members} />
          <span className="text-xs font-medium text-gray-500">
            {trip.places.length} place{trip.places.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </a>
  );
}

export function Home({ onNewTrip }) {
  const { trips, users } = useStore();
  const places = trips.reduce((n, t) => n + t.places.length, 0);
  const upcoming = trips
    .filter((t) => (daysUntil(t.startDate) ?? -1) >= 0)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Trips" value={trips.length} Icon={MapIcon} />
        <StatCard label="Places pinned" value={places} Icon={MapPinIcon} tone="emerald" />
        <StatCard label="Travelers" value={users.length} Icon={UsersIcon} tone="violet" />
        <StatCard
          label="Next trip"
          value={upcoming ? upcoming.location.name : '—'}
          hint={upcoming ? formatDateRange(upcoming.startDate, upcoming.endDate) : 'Add dates to a trip'}
          Icon={CalendarDaysIcon}
          tone="amber"
        />
      </div>

      {trips.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-900/40">
            <MapIcon className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">Where to next?</h2>
          <p className="mt-1 max-w-sm text-sm text-gray-500">
            Create a trip, pick a destination, invite your travel crew and pin every place you want to see.
          </p>
          <Button className="mt-6 btn-bold-primary" iconStart={PlusIcon} onClick={onNewTrip}>
            Plan your first trip
          </Button>
        </div>
      ) : (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-200">Your trips</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {trips.map((t) => (
              <TripCard key={t.id} trip={t} />
            ))}
            <button
              type="button"
              onClick={onNewTrip}
              className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 text-sm font-medium text-gray-500 transition hocus:border-primary-300 hocus:text-primary-600 dark:border-gray-700"
            >
              <PlusIcon className="h-6 w-6" />
              New trip
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
