import { useMemo, useState } from 'react';
import { Button, useToast } from '@fluid-design/fluid-ui';
import {
  CalendarDaysIcon,
  MapPinIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
  XMarkIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { CATEGORIES, categoryOf, navigate, useStore } from '../lib/store.jsx';
import { OFFLINE, searchPlaces } from '../lib/geocode.js';
import { daysUntil, formatDateRange, tripDays } from '../lib/format.js';
import { Avatar } from '../components/Avatar.jsx';
import { LocationSearch } from '../components/LocationSearch.jsx';
import { StatCard } from '../components/StatCard.jsx';
import { TripMap } from '../components/TripMap.jsx';

function Travelers({ trip }) {
  const { usersById, currentUserId, addMember, removeMember, setCurrentUser } = useStore();
  const [name, setName] = useState('');
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);
  const placeCount = (uid) => trip.places.filter((p) => p.addedBy === uid).length;

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    addMember(trip.id, name);
    setName('');
  };

  return (
    <section className="card" aria-labelledby="travelers-title">
      <div className="card-header">
        <h2 id="travelers-title" className="card-title flex items-center gap-2">
          <UsersIcon className="h-4 w-4 text-gray-400" /> Travelers
        </h2>
        <span className="text-xs text-gray-400">{members.length}</span>
      </div>
      <ul className="divide-y divide-gray-100 px-2 dark:divide-gray-700">
        {members.map((u) => (
          <li key={u.id} className="group flex items-center gap-3 px-3 py-2.5">
            <Avatar user={u} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {u.name}
                {u.id === currentUserId && <span className="ml-1.5 text-xs font-normal text-primary-600">(you)</span>}
              </p>
              <p className="text-xs text-gray-400">
                {placeCount(u.id)} place{placeCount(u.id) === 1 ? '' : 's'} pinned
              </p>
            </div>
            {u.id !== currentUserId && (
              <Button size="xs" className="btn-light-primary" onClick={() => setCurrentUser(u.id)}>
                Act as
              </Button>
            )}
            {members.length > 1 && (
              <button
                type="button"
                aria-label={`Remove ${u.name} from trip`}
                onClick={() => removeMember(trip.id, u.id)}
                className="rounded-md p-1 text-gray-300 opacity-0 transition hocus:bg-rose-50 hocus:text-rose-600 group-hover:opacity-100 focus-visible:opacity-100"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
        <label htmlFor="add-traveler" className="sr-only">
          Traveler name
        </label>
        <input
          id="add-traveler"
          className="fluid-input"
          placeholder="Add a traveler by name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {/* Fluid's Button always renders type="button", so submit explicitly. */}
        <Button onClick={submit} className="btn-light-primary" iconOnly icon={UserPlusIcon} sr="Add traveler" disabled={!name.trim()} />
      </form>
    </section>
  );
}

function CategoryPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          onClick={() => onChange(c.id)}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ${
            value === c.id
              ? 'bg-primary-500 text-white ring-primary-500'
              : 'bg-white text-gray-600 ring-gray-200 hocus:ring-primary-300 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700'
          }`}
        >
          {c.emoji} {c.label}
        </button>
      ))}
    </div>
  );
}

function AddPlace({ trip, onAdded }) {
  const { addPlace, currentUser } = useStore();
  const [category, setCategory] = useState('sight');
  const [notes, setNotes] = useState('');
  const [present] = useToast();

  return (
    <section className="card" aria-labelledby="add-place-title">
      <div className="card-header">
        <h2 id="add-place-title" className="card-title flex items-center gap-2">
          <SparklesIcon className="h-4 w-4 text-gray-400" /> Add a place to visit
        </h2>
        <Avatar user={currentUser} size="sm" />
      </div>
      <div className="space-y-3 p-4">
        <LocationSearch
          id="place-search"
          placeholder={OFFLINE ? `Search towns near ${trip.location.name}…` : `Search places in ${trip.location.name}…`}
          search={(q, signal) => searchPlaces(q, trip.location.bbox, signal)}
          onSelect={(r) => {
            const id = addPlace(trip.id, {
              name: r.name,
              address: r.displayName,
              lat: r.lat,
              lon: r.lon,
              category,
              notes: notes.trim(),
            });
            setNotes('');
            onAdded(id);
            present({ title: 'Pinned!', message: `${r.name} was added to the map.`, role: 'success' });
          }}
        />
        <CategoryPicker value={category} onChange={setCategory} />
        <label htmlFor="place-notes" className="sr-only">
          Note
        </label>
        <input
          id="place-notes"
          className="fluid-input"
          placeholder="Optional note (e.g. “sunset is best”)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <p className="text-xs text-gray-400">
          {OFFLINE
            ? 'Demo map: search covers towns only. Click anywhere on the map to drop a pin and name it.'
            : 'Tip: click anywhere on the map to drop a pin.'}
        </p>
      </div>
    </section>
  );
}

function PlacesList({ trip, places, filter, setFilter, selectedId, onSelect }) {
  const { usersById, removePlace } = useStore();
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);

  return (
    <section className="card flex min-h-0 flex-col" aria-labelledby="places-title">
      <div className="card-header">
        <h2 id="places-title" className="card-title flex items-center gap-2">
          <MapPinIcon className="h-4 w-4 text-gray-400" /> Places to visit
        </h2>
        <span className="text-xs text-gray-400">{places.length}</span>
      </div>
      {members.length > 1 && (
        <div className="flex flex-wrap gap-1.5 border-b border-gray-100 px-4 py-3 dark:border-gray-700" aria-label="Filter by traveler">
          <FilterChip active={!filter} onClick={() => setFilter(null)}>
            Everyone
          </FilterChip>
          {members.map((u) => (
            <FilterChip key={u.id} active={filter === u.id} onClick={() => setFilter(filter === u.id ? null : u.id)}>
              <span className="h-2 w-2 rounded-full" style={{ background: u.color }} />
              {u.name}
            </FilterChip>
          ))}
        </div>
      )}
      {places.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-gray-400">
          {filter ? 'No places from this traveler yet.' : 'Nothing pinned yet. Search above or click the map.'}
        </p>
      ) : (
        <ul className="max-h-[420px] divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700">
          {places.map((p) => {
            const u = usersById[p.addedBy];
            const cat = categoryOf(p.category);
            const active = p.id === selectedId;
            return (
              <li key={p.id} className={`group flex items-start gap-3 px-4 py-3 transition ${active ? 'bg-primary-50/70 dark:bg-primary-900/30' : ''}`}>
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base"
                  style={{ background: `${u?.color || '#888b8f'}22` }}
                  aria-hidden
                >
                  {cat.emoji}
                </span>
                <button type="button" onClick={() => onSelect(p.id)} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-medium group-hover:text-primary-700 dark:group-hover:text-primary-300">{p.name}</p>
                  <p className="truncate text-xs text-gray-400">{p.address}</p>
                  {p.notes && <p className="mt-0.5 truncate text-xs italic text-gray-500">“{p.notes}”</p>}
                </button>
                <Avatar user={u} size="sm" />
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => removePlace(trip.id, p.id)}
                  className="rounded-md p-1 text-gray-300 opacity-0 transition hocus:bg-rose-50 hocus:text-rose-600 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition ${
        active
          ? 'bg-gray-800 text-white ring-gray-800 dark:bg-white dark:text-gray-900'
          : 'text-gray-600 ring-gray-200 hocus:ring-gray-300 dark:text-gray-300 dark:ring-gray-700'
      }`}
    >
      {children}
    </button>
  );
}

export function Trip({ tripId }) {
  const { trips, usersById, addPlace, removePlace, deleteTrip } = useStore();
  const trip = trips.find((t) => t.id === tripId);
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState(null);
  const [present] = useToast();

  const places = useMemo(
    () => (trip ? (filter ? trip.places.filter((p) => p.addedBy === filter) : trip.places) : []),
    [trip, filter]
  );

  if (!trip) {
    return (
      <div className="card px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">Trip not found</h2>
        <p className="mt-1 text-sm text-gray-500">It may have been deleted.</p>
        <Button className="mt-6 btn-primary" onClick={() => navigate('/')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const days = tripDays(trip.startDate, trip.endDate);
  const until = daysUntil(trip.startDate);
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Destination" value={trip.location.name} hint={trip.location.displayName} Icon={MapPinIcon} />
        <StatCard
          label="When"
          value={days ? `${days} day${days === 1 ? '' : 's'}` : '—'}
          hint={formatDateRange(trip.startDate, trip.endDate)}
          Icon={CalendarDaysIcon}
          tone="amber"
        />
        <StatCard label="Travelers" value={members.length} hint={members.map((m) => m.name).join(', ')} Icon={UsersIcon} tone="violet" />
        <StatCard
          label="Places pinned"
          value={trip.places.length}
          hint={until != null && until >= 0 ? `Trip starts in ${until} day${until === 1 ? '' : 's'}` : undefined}
          Icon={SparklesIcon}
          tone="emerald"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="card flex flex-col lg:col-span-2" aria-labelledby="map-title">
          <div className="card-header">
            <h2 id="map-title" className="card-title">
              Map of {trip.location.name}
            </h2>
            <div className="flex items-center gap-3">
              {members.map((u) => (
                <span key={u.id} className="hidden items-center gap-1.5 text-xs text-gray-500 sm:inline-flex">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: u.color }} />
                  {u.name}
                </span>
              ))}
            </div>
          </div>
          <div className="h-[420px] flex-1 lg:h-auto lg:min-h-[640px]">
            <TripMap
              trip={trip}
              places={places}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onRemovePlace={(id) => removePlace(trip.id, id)}
              onAddPlace={(p) => {
                const id = addPlace(trip.id, p);
                setSelectedId(id);
                present({ title: 'Pinned!', message: `${p.name} was added to the map.`, role: 'success' });
              }}
            />
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <AddPlace trip={trip} onAdded={setSelectedId} />
          <PlacesList
            trip={trip}
            places={places}
            filter={filter}
            setFilter={setFilter}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          <Travelers trip={trip} />
          <Button
            weight="clear"
            color="red"
            size="sm"
            iconStart={TrashIcon}
            className="self-start"
            onClick={() => {
              if (window.confirm(`Delete “${trip.name}”? This can’t be undone.`)) {
                deleteTrip(trip.id);
                navigate('/');
              }
            }}
          >
            Delete trip
          </Button>
        </div>
      </div>
    </div>
  );
}
