import { useEffect, useMemo, useState } from 'react';
import { Button, useToast } from '@fluid-design/fluid-ui';
import {
  CalendarDaysIcon,
  MapPinIcon,
  PhotoIcon,
  LinkIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { categoryOf, navigate, useStore } from '../lib/store.jsx';
import { geocodeAddress, reverseGeocode } from '../lib/geocode.js';
import { daysUntil, formatDateRange, tripDays } from '../lib/format.js';
import { Avatar } from '../components/Avatar.jsx';
import { BottomSheet } from '../components/BottomSheet.jsx';
import { AddPlaceSearch, PlaceDetail, PlaceForm } from '../components/PlacePanels.jsx';
import { StatCard } from '../components/StatCard.jsx';
import { TripMap } from '../components/TripMap.jsx';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

// category starts empty: the user picks the type before adding
const emptyDraft = () => ({ name: '', address: '', category: '', notes: '', refs: [] });

function Travelers({ trip }) {
  const { usersById, currentUserId, addMember, removeMember, setCurrentUser, deleteTrip } = useStore();
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);
  const placeCount = (uid) => trip.places.filter((p) => p.addedBy === uid).length;

  const submit = (e) => {
    e?.preventDefault();
    if (!name.trim()) return;
    addMember(trip.id, name);
    setName('');
  };

  return (
    <div className="space-y-4">
      <ul className="-mx-2 divide-y divide-gray-100 dark:divide-gray-700">
        {members.map((u) => (
          <li key={u.id} className="flex items-center gap-3 px-2 py-2.5">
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
              <button
                type="button"
                onClick={() => setCurrentUser(u.id)}
                className="min-h-[36px] rounded-lg bg-primary-50 px-3 text-xs font-semibold text-primary-700 hocus:bg-primary-100 dark:bg-primary-900/40 dark:text-primary-200"
              >
                Act as
              </button>
            )}
            {members.length > 1 && (
              <button
                type="button"
                aria-label={`Remove ${u.name} from trip`}
                onClick={() => removeMember(trip.id, u.id)}
                className="rounded-md p-2 text-gray-300 transition hocus:bg-rose-50 hocus:text-rose-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2">
        <label htmlFor="add-traveler" className="sr-only">
          Traveler name
        </label>
        <input
          id="add-traveler"
          className="fluid-input"
          placeholder="Add a traveler by name"
          enterKeyHint="done"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {/* Fluid's Button always renders type="button", so submit explicitly. */}
        <Button onClick={submit} className="btn-light-primary" iconOnly icon={UserPlusIcon} sr="Add traveler" disabled={!name.trim()} />
      </form>
      <p className="text-xs text-gray-400">
        Use “Act as” to add places as someone else. Trips are saved on this device for now.
      </p>
      <div className="border-t border-gray-100 pt-3 dark:border-gray-700">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-600 dark:text-gray-300">Delete “{trip.name}” and all its places?</span>
            <button
              type="button"
              onClick={() => {
                deleteTrip(trip.id);
                navigate('/');
              }}
              className="min-h-[40px] rounded-lg bg-rose-600 px-3 font-semibold text-white"
            >
              Delete trip
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-[40px] rounded-lg px-3 text-gray-500">
              Keep it
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-rose-600 hocus:bg-rose-50 dark:hocus:bg-rose-900/30"
          >
            <TrashIcon className="h-4 w-4" /> Delete trip
          </button>
        )}
      </div>
    </div>
  );
}

function PlacesList({ trip, places, filter, setFilter, onSelect, onAdd }) {
  const { usersById } = useStore();
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);

  return (
    <div className="space-y-3">
      {members.length > 1 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" aria-label="Filter by traveler">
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
        <div className="py-6 text-center">
          <p className="text-sm text-gray-500">
            {filter ? 'No places from this traveler yet.' : 'Nothing pinned yet. Search for a place or tap the map.'}
          </p>
          {!filter && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white"
            >
              <PlusIcon className="h-4 w-4" /> Add a place
            </button>
          )}
        </div>
      ) : (
        <ul className="-mx-4 divide-y divide-gray-100 dark:divide-gray-700">
          {places.map((p) => {
            const u = usersById[p.addedBy];
            const cat = categoryOf(p.category);
            const photo = p.refs?.find((r) => r.kind === 'image');
            const links = p.refs?.filter((r) => r.kind === 'link').length || 0;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onSelect(p.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hocus:bg-gray-50 dark:hocus:bg-gray-700/40"
                >
                  {photo ? (
                    <img src={photo.url} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg"
                      style={{ background: `${u?.color || '#888b8f'}22` }}
                      aria-hidden
                    >
                      {cat.emoji}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-gray-400">{p.address}</span>
                    {(p.notes || links > 0 || photo) && (
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                        {photo && <PhotoIcon className="h-3.5 w-3.5" aria-label="Has photos" />}
                        {links > 0 && <LinkIcon className="h-3.5 w-3.5" aria-label="Has links" />}
                        {p.notes && <span className="truncate italic">“{p.notes}”</span>}
                      </span>
                    )}
                  </span>
                  <Avatar user={u} size="sm" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition ${
        active
          ? 'bg-gray-800 text-white ring-gray-800 dark:bg-white dark:text-gray-900'
          : 'text-gray-600 ring-gray-200 hocus:ring-gray-300 dark:text-gray-300 dark:ring-gray-700'
      }`}
    >
      {children}
    </button>
  );
}

function Tabs({ tab, setTab, counts }) {
  const tabs = [
    ['places', 'Places', counts.places],
    ['add', 'Add place'],
    ['people', 'Travelers', counts.people],
  ];
  return (
    <div className="flex gap-1 border-b border-gray-100 px-3 dark:border-gray-700" role="tablist">
      {tabs.map(([id, label, n]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => setTab(id)}
          className={`relative flex min-h-[44px] flex-1 items-center justify-center gap-1 whitespace-nowrap text-sm font-medium transition ${
            tab === id ? 'text-primary-700 dark:text-primary-300' : 'text-gray-500 hocus:text-gray-800 dark:hocus:text-gray-200'
          }`}
        >
          {id === 'add' && <PlusIcon className="h-4 w-4" />}
          {label}
          {n != null && <span className="text-xs text-gray-400">{n}</span>}
          {tab === id && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary-500" />}
        </button>
      ))}
    </div>
  );
}

export function Trip({ tripId }) {
  const { trips, usersById, addPlace, updatePlace, saveError } = useStore();
  const trip = trips.find((t) => t.id === tripId);
  const desktop = useMediaQuery('(min-width: 1024px)');
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState(null);
  const [tab, setTab] = useState('places');
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState(null); // {kind: looking|placing|error}
  const [snap, setSnap] = useState('half');
  const [sheetH, setSheetH] = useState(0);
  const [present] = useToast();

  useEffect(() => {
    if (saveError) {
      present({
        title: 'This device is out of space',
        message: 'The last change could not be saved. Try removing some photos.',
        role: 'error',
      });
    }
  }, [saveError, present]);

  const places = useMemo(
    () => (trip ? (filter ? trip.places.filter((p) => p.addedBy === filter) : trip.places) : []),
    [trip, filter]
  );

  if (!trip) {
    return (
      <div className="card m-4 px-6 py-16 text-center lg:m-0">
        <h2 className="text-lg font-semibold">Trip not found</h2>
        <p className="mt-1 text-sm text-gray-500">It may have been deleted.</p>
        <Button className="mt-6 btn-primary" onClick={() => navigate('/')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const selected = trip.places.find((p) => p.id === selectedId) || null;
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);
  const open = (s) => !desktop && setSnap((cur) => (cur === 'full' && (s === 'half' || s === 'tall') ? cur : s));

  const commit = (d) => {
    const id = addPlace(trip.id, {
      name: d.name.trim(),
      address: d.address.trim(),
      lat: d.lat,
      lon: d.lon,
      category: d.category,
      notes: d.notes.trim(),
      refs: d.refs,
      approx: !!d.approx,
    });
    setDraft(null);
    setStatus(null);
    setTab('places');
    setSelectedId(id);
    open('half');
    present({ title: 'Added to your trip', message: `${d.name.trim()} is on the map.`, role: 'success' });
  };

  // Find a typed address on the map. This only shows a preview pin; adding is a separate step.
  const locate = async () => {
    if (!draft?.name.trim()) return;
    const name = draft.name.trim();
    const address = draft.address.trim();
    setStatus({ kind: 'looking' });
    try {
      const found =
        (await geocodeAddress(address ? `${name}, ${address}` : name, trip.location)) ||
        (address && (await geocodeAddress(address, trip.location)));
      if (found) {
        setDraft((d) => ({
          ...d,
          lat: found.lat,
          lon: found.lon,
          address: d.address || found.address || found.displayName,
          fromSearch: true,
          fly: true,
        }));
        setStatus(null);
        open('tall');
        return;
      }
    } catch {
      /* fall through to tapping the map */
    }
    setStatus({ kind: 'placing' });
    open('peek');
  };

  const onMapClick = ({ lat, lon }) => {
    setSelectedId(null);
    if (draft && tab === 'add') {
      // move the preview pin; still nothing is added
      setDraft((d) => ({ ...d, lat, lon, approx: false, fly: false, fromSearch: true }));
      if (status?.kind === 'placing') {
        setStatus(null);
        open('tall');
      }
      return;
    }
    // a new place where they tapped; fill in the address if we can
    setDraft({ ...emptyDraft(), lat, lon, fromSearch: true });
    setStatus(null);
    setTab('add');
    open('tall');
    reverseGeocode(lat, lon)
      .then((r) => r && setDraft((d) => (d && d.lat === lat && !d.address ? { ...d, address: r.displayName || '', name: d.name || r.name || '' } : d)))
      .catch(() => {});
  };

  const changeTab = (t) => {
    setTab(t);
    setSelectedId(null);
    if (!desktop && snap === 'peek') setSnap('half');
  };

  let content;
  if (selected) {
    content = <PlaceDetail key={selected.id} trip={trip} place={selected} onBack={() => setSelectedId(null)} />;
  } else if (tab === 'add') {
    content = draft ? (
      <PlaceForm
        draft={draft}
        setDraft={setDraft}
        status={status}
        onLocate={locate}
        onAdd={() => commit(draft)}
        onCancel={() => {
          setDraft(null);
          setStatus(null);
        }}
      />
    ) : (
      <AddPlaceSearch
        trip={trip}
        onPick={(r) => {
          setDraft({ ...emptyDraft(), ...r, fromSearch: true, fly: true });
          setStatus(null);
          open('tall');
        }}
        onManual={(name) => {
          setDraft({ ...emptyDraft(), name });
          setStatus(null);
          open('full');
        }}
      />
    );
  } else if (tab === 'people') {
    content = <Travelers trip={trip} />;
  } else {
    content = (
      <PlacesList
        trip={trip}
        places={places}
        filter={filter}
        setFilter={setFilter}
        onSelect={(id) => {
          setSelectedId(id);
          open('half');
        }}
        onAdd={() => changeTab('add')}
      />
    );
  }

  // while reviewing a new place, give the sheet's room to the review itself
  const reviewing = !selected && tab === 'add' && !!draft;
  const tabs = <Tabs tab={selected ? null : tab} setTab={changeTab} counts={{ places: trip.places.length, people: members.length }} />;

  const map = (
    <TripMap
      trip={trip}
      places={places}
      selectedId={selectedId}
      onSelect={(id) => {
        setSelectedId(id);
        open('half');
      }}
      draft={tab === 'add' ? draft : null}
      onMapClick={onMapClick}
      onMoveDraft={(lat, lon) => setDraft((d) => ({ ...d, lat, lon, approx: false, fly: false }))}
      onMovePlace={(id, lat, lon) => updatePlace(trip.id, id, { lat, lon, approx: false })}
      bottomInset={desktop ? 0 : sheetH}
    />
  );

  const placingBanner = status?.kind === 'placing' && (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-[600] flex justify-center">
      <p className="pointer-events-auto rounded-full bg-gray-900/90 px-4 py-2 text-sm font-medium text-white shadow-lg">
        Tap the map where “{draft?.name}” is
      </p>
    </div>
  );

  if (!desktop) {
    return (
      <div className="absolute inset-0">
        <div className="absolute inset-0">{map}</div>
        {placingBanner}
        <BottomSheet snap={snap} setSnap={setSnap} header={reviewing ? null : tabs} onHeight={setSheetH}>
          <div className="pt-3">{content}</div>
        </BottomSheet>
      </div>
    );
  }

  const days = tripDays(trip.startDate, trip.endDate);
  const until = daysUntil(trip.startDate);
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
      <div className="grid h-[calc(100vh-15rem)] min-h-[560px] grid-cols-[minmax(0,1fr)_minmax(340px,400px)] gap-6">
        <section className="card relative overflow-hidden" aria-label={`Map of ${trip.location.name}`}>
          {map}
          {placingBanner}
        </section>
        <section className="card flex min-h-0 flex-col overflow-hidden">
          {tabs}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">{content}</div>
        </section>
      </div>
    </div>
  );
}
