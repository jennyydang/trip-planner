import { useEffect, useMemo, useState } from 'react';
import { Button, useToast } from '@fluid-design/fluid-ui';
import {
  CalendarDaysIcon,
  MapPinIcon,
  PhotoIcon,
  LinkIcon,
  PlusIcon,
  SparklesIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { categoryOf, navigate, useStore } from '../lib/store.jsx';
import { geocodeAddress, lookupHours, reverseGeocode } from '../lib/geocode.js';
import { dayCount, daysUntil, formatDateRange, tripDays } from '../lib/format.js';
import { routeStops } from '../lib/routing.js';
import { Itinerary, placesForDay } from '../components/Itinerary.jsx';
import { EMPTY_FILTERS, PlaceFilters, activeFilterCount, applyFilters } from '../components/PlaceFilters.jsx';
import { PlaceTags, VoteButton } from '../components/PlaceBits.jsx';
import { TripSettings } from '../components/TripSettings.jsx';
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

/** Route through a day's stops, recomputed when they or the travel mode change. */
function useDayRoute(stops, mode) {
  const key = `${mode}|${stops.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(';')}`;
  const [route, setRoute] = useState(null);
  useEffect(() => {
    if (stops.length < 2) return;
    const ac = new AbortController();
    routeStops(stops, mode, ac.signal)
      .then((r) => setRoute({ ...r, key }))
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (stops.length < 2) return stops.length ? { legs: [], line: [], estimated: false } : null;
  // only the route for these exact stops; null while it's being worked out
  return route?.key === key ? route : null;
}

// category starts empty: the user picks the type before adding
const emptyDraft = () => ({ name: '', address: '', category: '', notes: '', refs: [], priority: '', hours: '', osm: '' });

function PlacesList({ trip, places, filters, setFilters, onSelect, onAdd }) {
  const { usersById } = useStore();
  const filtered = activeFilterCount(filters) > 0;

  return (
    <div className="space-y-3">
      {trip.places.length > 0 && <PlaceFilters trip={trip} filters={filters} setFilters={setFilters} />}
      {places.length === 0 ? (
        <div className="py-6 text-center">
          <p className="text-sm text-gray-500">
            {filtered ? 'No places match these filters.' : 'Nothing pinned yet. Search for a place or tap the map.'}
          </p>
          {filtered ? (
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold text-primary-700 ring-1 ring-primary-200"
            >
              Clear filters
            </button>
          ) : (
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
              <li key={p.id} className={`flex items-center pr-2 ${p.visited ? 'opacity-60' : ''}`}>
                <button
                  type="button"
                  onClick={() => onSelect(p.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-1 text-left transition hocus:bg-gray-50 dark:hocus:bg-gray-700/40"
                >
                  <span className="relative shrink-0">
                    {photo ? (
                      <img src={photo.url} alt="" className="h-11 w-11 rounded-lg object-cover" />
                    ) : (
                      <span
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-lg"
                        style={{ background: `${u?.color || '#888b8f'}22` }}
                        aria-hidden
                      >
                        {cat.emoji}
                      </span>
                    )}
                    <Avatar user={u} size="sm" ring className="absolute -bottom-1 -right-1 !h-5 !w-5 !text-[9px]" />
                  </span>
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
                    <PlaceTags place={p} />
                  </span>
                </button>
                <VoteButton trip={trip} place={p} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Tabs({ tab, setTab, counts }) {
  const tabs = [
    ['places', 'Places', counts.places],
    ['days', 'Days'],
    ['add', 'Add'],
    ['people', 'People', counts.people],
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
          {id === 'days' && <CalendarDaysIcon className="h-4 w-4" />}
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
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [tab, setTab] = useState('places');
  const [day, setDay] = useState(1);
  const [mode, setMode] = useState(() => localStorage.getItem('trip-planner:travel-mode') || 'walk');
  useEffect(() => localStorage.setItem('trip-planner:travel-mode', mode), [mode]);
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

  const places = useMemo(() => (trip ? applyFilters(trip.places, filters) : []), [trip, filters]);
  const curDay = trip ? Math.min(day, dayCount(trip)) : 1;
  const stops = useMemo(() => (trip ? placesForDay(trip, curDay) : []), [trip, curDay]);
  const route = useDayRoute(tab === 'days' ? stops : [], mode);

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
      priority: d.priority || '',
      hours: d.hours || '',
      osm: d.osm || '',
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
          // fill in opening hours from OpenStreetMap when it has them
          if (r.osm)
            lookupHours(r.osm)
              .then((hours) => hours && setDraft((d) => (d && d.osm === r.osm && !d.hours ? { ...d, hours } : d)))
              .catch(() => {});
        }}
        onManual={(name) => {
          setDraft({ ...emptyDraft(), name });
          setStatus(null);
          open('full');
        }}
      />
    );
  } else if (tab === 'people') {
    content = <TripSettings trip={trip} />;
  } else if (tab === 'days') {
    content = (
      <Itinerary
        trip={trip}
        day={curDay}
        setDay={setDay}
        mode={mode}
        setMode={setMode}
        route={route}
        onSelect={(id) => {
          setSelectedId(id);
          open('half');
        }}
      />
    );
  } else {
    content = (
      <PlacesList
        trip={trip}
        places={places}
        filters={filters}
        setFilters={setFilters}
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
      places={tab === 'days' && stops.length ? (selected && !stops.includes(selected) ? [...stops, selected] : stops) : places}
      numbers={tab === 'days' ? Object.fromEntries(stops.map((p, i) => [p.id, i + 1])) : null}
      routeLine={tab === 'days' ? route?.line : null}
      fitKey={tab === "days" && stops.length ? `day-${curDay}-${stops.map((p) => p.id).sort().join()}` : null}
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
