import { Fragment } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Bars2Icon, MapIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { categoryOf, useStore } from '../lib/store.jsx';
import { dayCount, dayDate } from '../lib/format.js';
import { formatDistance, formatDuration } from '../lib/routing.js';
import { dayDirectionsLink } from '../lib/links.js';
import { PlaceTags } from './PlaceBits.jsx';
import { Chip } from './PlaceFilters.jsx';

/** Places planned for day `n`, in visiting order. */
export const placesForDay = (trip, n) =>
  trip.places.filter((p) => p.day === n).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || 0) - (b.createdAt || 0));

const MODE_ICON = { walk: '🚶', drive: '🚗' };

function Stop({ place, index, onSelect, onRemove, done }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: place.id });
  const cat = categoryOf(place.category);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex items-center gap-2 rounded-xl bg-white py-1.5 pl-1 pr-1 ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700 ${
        isDragging ? 'z-10 shadow-lg ring-primary-300' : ''
      }`}
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${place.name}`}
        className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-gray-400 active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <Bars2Icon className="h-5 w-5" />
      </button>
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${done ? 'bg-emerald-500' : 'bg-primary-500'}`}
        aria-hidden
      >
        {done ? '✓' : index + 1}
      </span>
      <button type="button" onClick={() => onSelect(place.id)} className="min-w-0 flex-1 py-1 text-left">
        <span className={`block truncate text-sm font-medium ${done ? 'text-gray-400 line-through' : ''}`}>
          <span aria-hidden>{cat.emoji}</span> {place.name}
        </span>
        <PlaceTags place={place} showDay={false} />
      </button>
      <button
        type="button"
        aria-label={`Take ${place.name} off this day`}
        onClick={() => onRemove(place.id)}
        className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-gray-300 hocus:bg-gray-100 hocus:text-gray-600 dark:hocus:bg-gray-700"
      >
        <XMarkIcon className="h-4 w-4" />
      </button>
    </li>
  );
}

function Leg({ leg, mode, estimated }) {
  if (!leg) return null;
  return (
    <li className="flex items-center gap-2 py-1 pl-[3.1rem] text-xs text-gray-500 dark:text-gray-400" aria-label="Travel time">
      <span className="h-4 border-l-2 border-dotted border-gray-300 dark:border-gray-600" aria-hidden />
      <span>
        {MODE_ICON[mode]} {estimated && '~'}
        {formatDuration(leg.seconds)} · {formatDistance(leg.meters)}
      </span>
    </li>
  );
}

/**
 * Day-by-day plan. `day` is the selected day (1-based); `route` is the
 * route through that day's stops ({ legs, estimated }) worked out by the page,
 * which also draws it on the map.
 */
export function Itinerary({ trip, day, setDay, mode, setMode, route, onSelect }) {
  const { updatePlace, updatePlaces, updateTrip } = useStore();
  const days = dayCount(trip);
  const stops = placesForDay(trip, day);
  const unplanned = trip.places
    .filter((p) => !p.day && !p.visited)
    .sort((a, b) => (a.priority === 'must' ? -1 : 0) - (b.priority === 'must' ? -1 : 0) || b.votes.length - a.votes.length);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const ids = stops.map((p) => p.id);
    const next = arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id));
    updatePlaces(trip.id, Object.fromEntries(next.map((id, i) => [id, { order: i }])));
  };

  const addToDay = (id) => {
    const order = stops.reduce((m, p) => Math.max(m, (p.order ?? 0) + 1), 0);
    updatePlace(trip.id, id, { day, order });
  };

  const total = route?.legs?.reduce((s, l) => s + l.seconds, 0) || 0;
  const directions = dayDirectionsLink(stops, mode);
  const lastIsExtra = days > 1 && (trip.extraDays || 0) > 0 && !placesForDay(trip, days).length;

  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Days">
        {Array.from({ length: days }, (_, i) => i + 1).map((n) => {
          const count = trip.places.filter((p) => p.day === n).length;
          const date = dayDate(trip, n, { month: 'short', day: 'numeric' });
          return (
            <Chip key={n} active={day === n} onClick={() => setDay(n)} className="!rounded-xl">
              <span className="font-semibold">Day {n}</span>
              {date && <span className="opacity-70">{date}</span>}
              {count > 0 && <span className="opacity-70">· {count}</span>}
            </Chip>
          );
        })}
        <Chip
          active={false}
          onClick={() => {
            updateTrip(trip.id, { extraDays: (trip.extraDays || 0) + 1 });
            setDay(days + 1);
          }}
          className="!rounded-xl"
        >
          <PlusIcon className="h-4 w-4" /> Add day
        </Chip>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">
            Day {day}
            {dayDate(trip, day, { weekday: 'long', month: 'short', day: 'numeric' }) && (
              <span className="font-normal text-gray-500"> · {dayDate(trip, day, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
            )}
          </h3>
          {stops.length > 1 && (
            <p className="text-xs text-gray-500">
              {stops.length} stops · {route ? `${route.estimated ? 'about ' : ''}${formatDuration(total)} ${mode === 'walk' ? 'walking' : 'driving'}` : 'working out travel times…'}
            </p>
          )}
        </div>
        <div className="flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-700" role="radiogroup" aria-label="Travel by">
          {[
            ['walk', 'Walk'],
            ['drive', 'Drive'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              onClick={() => setMode(id)}
              className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold transition ${
                mode === id ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-900 dark:text-white' : 'text-gray-500'
              }`}
            >
              {MODE_ICON[id]} {label}
            </button>
          ))}
        </div>
      </div>

      {stops.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-500 dark:border-gray-700">
          Nothing planned for Day {day} yet. Add places from the list below.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={stops.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-0">
              {stops.map((p, i) => (
                <Fragment key={p.id}>
                  {i > 0 && <Leg leg={route?.legs?.[i - 1]} mode={mode} estimated={route?.estimated} />}
                  <Stop place={p} index={i} done={!!p.visited} onSelect={onSelect} onRemove={(id) => updatePlace(trip.id, id, { day: null })} />
                </Fragment>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {directions && (
        <a
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gray-800 px-4 text-sm font-semibold text-white hocus:bg-gray-700 dark:bg-white dark:text-gray-900"
        >
          <MapIcon className="h-4 w-4" /> {stops.length > 1 ? 'Directions for the day' : 'Directions'} in Google Maps
        </a>
      )}

      <section className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-700">
        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
          Add to Day {day} <span className="font-normal text-gray-400">· {unplanned.length} not planned yet</span>
        </h4>
        {unplanned.length === 0 ? (
          <p className="text-sm text-gray-500">{trip.places.length ? 'Every place is on a day. 🎉' : 'Add some places first.'}</p>
        ) : (
          <ul className="-mx-4 divide-y divide-gray-100 dark:divide-gray-700">
            {unplanned.map((p) => (
              <li key={p.id} className="flex items-center gap-2 px-4">
                <button type="button" onClick={() => onSelect(p.id)} className="min-w-0 flex-1 py-2.5 text-left">
                  <span className="block truncate text-sm font-medium">
                    <span aria-hidden>{categoryOf(p.category).emoji}</span> {p.name}
                  </span>
                  <PlaceTags place={p} />
                </button>
                {p.votes.length > 0 && <span className="text-xs text-rose-500">♥ {p.votes.length}</span>}
                <button
                  type="button"
                  onClick={() => addToDay(p.id)}
                  aria-label={`Add ${p.name} to Day ${day}`}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg bg-primary-50 px-3 text-xs font-semibold text-primary-700 hocus:bg-primary-100 dark:bg-primary-900/40 dark:text-primary-200"
                >
                  <PlusIcon className="h-4 w-4" /> Day {day}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lastIsExtra && (
        <button
          type="button"
          onClick={() => {
            updateTrip(trip.id, { extraDays: Math.max(0, (trip.extraDays || 0) - 1) });
            if (day >= days) setDay(days - 1);
          }}
          className="text-xs font-medium text-gray-400 underline"
        >
          Remove Day {days}
        </button>
      )}
    </div>
  );
}
