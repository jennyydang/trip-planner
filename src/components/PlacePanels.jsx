import { useState } from 'react';
import {
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  ChevronDownIcon,
  PlusIcon,
  ExclamationTriangleIcon,
  MapIcon,
  MapPinIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { CATEGORIES, PRIORITIES, categoryOf, useStore } from '../lib/store.jsx';
import { dayCount, dayDate } from '../lib/format.js';
import { isOpenAt, prettyHours } from '../lib/hours.js';
import { PlaceTags, VoteButton } from './PlaceBits.jsx';
import { OFFLINE, searchPlaces } from '../lib/geocode.js';
import { mapsLink } from '../lib/links.js';
import { Avatar } from './Avatar.jsx';
import { LocationSearch } from './LocationSearch.jsx';
import { ReferenceAdder, ReferenceList } from './References.jsx';

/** Big, tappable type tiles. Nothing is chosen until the user picks one. */
export function CategoryPicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Type of place">
      {CATEGORIES.map((c) => {
        const on = value === c.id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c.id)}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-xs font-medium leading-tight ring-1 transition ${
              on
                ? 'bg-primary-500 text-white shadow-sm ring-primary-500'
                : 'bg-white text-gray-700 ring-gray-200 hocus:ring-primary-300 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-700'
            }`}
          >
            <span className="text-xl leading-none" aria-hidden>
              {c.emoji}
            </span>
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

/** Must-do / Maybe. Tapping the chosen one again clears it. */
export function PriorityPicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Must-do or maybe">
      {PRIORITIES.map((p) => {
        const on = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? '' : p.id)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-medium ring-1 transition ${
              on
                ? p.id === 'must'
                  ? 'bg-amber-400 text-amber-950 ring-amber-400'
                  : 'bg-gray-700 text-white ring-gray-700 dark:bg-gray-200 dark:text-gray-900'
                : 'bg-white text-gray-700 ring-gray-200 hocus:ring-gray-300 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-700'
            }`}
          >
            <span aria-hidden>{p.emoji}</span> {p.label}
          </button>
        );
      })}
    </div>
  );
}

/** Search for a place, or start one by hand. */
export function AddPlaceSearch({ trip, onPick, onManual }) {
  const mode = OFFLINE ? 'towns' : 'live';
  const liveUrl = import.meta.env.VITE_LIVE_URL;
  const hint =
    mode === 'live' ? (
      'Search for a landmark, museum, store, restaurant or address. Or tap the map to drop a pin.'
    ) : (
      <>
        This preview can only search towns. Add anything else yourself, or tap the map to drop a pin.
        {liveUrl && (
          <>
            {' '}For full place search, open the{' '}
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-700 underline dark:text-primary-300">
              live app
            </a>
            .
          </>
        )}
      </>
    );
  return (
    <div className="space-y-3">
      <LocationSearch
        id="place-search"
        placeholder={mode === 'towns' ? `Search towns near ${trip.location.name}` : 'Times Square, a museum, a store…'}
        search={(q, signal) => searchPlaces(q, trip.location, signal)}
        onSelect={(r) => onPick({ name: r.name, address: r.address || r.displayName, lat: r.lat, lon: r.lon, osm: r.osm || '' })}
        footer={({ query, close }) => (
          <button
            type="button"
            onClick={() => {
              close();
              onManual(query);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-primary-700 hocus:bg-primary-50 dark:text-primary-300 dark:hocus:bg-primary-900/40"
          >
            <PencilSquareIcon className="h-4 w-4 shrink-0" />
            Not here? Add “{query}” yourself
          </button>
        )}
      />
      {hint && <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      <button
        type="button"
        onClick={() => onManual('')}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-primary-700 ring-1 ring-primary-200 transition hocus:bg-primary-50 dark:text-primary-300 dark:ring-primary-800"
      >
        <PencilSquareIcon className="h-4 w-4" /> Add it yourself with a name and address
      </button>
    </div>
  );
}

/**
 * Review a place before it's added. Nothing is saved until "Add to trip".
 * `draft`: name, address, lat/lon (once located), category ('' until chosen),
 * notes, refs. Without lat/lon the main button finds the address on the map
 * first and shows a preview pin; the user then picks a type and adds it.
 */
export function PlaceForm({ draft, setDraft, onLocate, onAdd, onCancel, status }) {
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const located = Number.isFinite(draft.lat);
  const [extrasOpen, setExtrasOpen] = useState(Boolean(draft.notes || draft.refs.length));
  const looking = status?.kind === 'looking';
  const [editing, setEditing] = useState(false);
  const extrasCount = (draft.notes.trim() ? 1 : 0) + draft.refs.length;

  let cta;
  if (!located) cta = { label: looking ? 'Finding it…' : 'Find on map', disabled: !draft.name.trim() || looking, run: onLocate };
  else if (!draft.category) cta = { label: 'Choose a type to add it', disabled: true };
  else cta = { label: 'Add to trip', disabled: !draft.name.trim(), run: onAdd };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cta.disabled) cta.run?.();
      }}
    >
      <div className="-mb-2 flex items-center gap-1">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back"
          className="-ml-2 rounded-lg p-2 text-gray-500 hocus:bg-gray-100 dark:hocus:bg-gray-700"
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </button>
        <h3 className="text-base font-semibold">{located ? 'Add this place?' : 'Add a place yourself'}</h3>
        {located && <span className="ml-auto text-xs text-gray-400">Drag the dashed pin to adjust</span>}
      </div>

      {/* 1. What and where. Once it's on the map, show a compact summary so the type picker is in view. */}
      {located && !editing ? (
        <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-gray-900/40 dark:ring-white/10">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200">
            <MapPinIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug">{draft.name || 'Unnamed place'}</p>
            {draft.address && <p className="text-sm text-gray-500 dark:text-gray-400">{draft.address}</p>}
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 rounded-lg px-2 py-1.5 text-sm font-medium text-primary-700 hocus:bg-primary-50 dark:text-primary-300"
          >
            Edit
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Name" id="place-name">
            <input
              id="place-name"
              className="fluid-input"
              required
              placeholder="e.g. Shakespeare and Company"
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Address" id="place-address">
            <input
              id="place-address"
              className="fluid-input"
              autoComplete="street-address"
              placeholder="Street, city"
              value={draft.address}
              onChange={(e) =>
                // a typed address (not one from search or a map tap) needs finding again
                set({ address: e.target.value, ...(draft.fromSearch ? {} : { lat: undefined, lon: undefined }) })
              }
            />
          </Field>
          {located ? (
            <button type="button" onClick={() => setEditing(false)} className="text-sm font-medium text-primary-700 dark:text-primary-300">
              Done editing
            </button>
          ) : status?.kind === 'placing' ? (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
              We couldn’t find that address. Tap the map where this place is.
            </p>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">We’ll find it on the map so you can check it before adding.</p>
          )}
          {status?.kind === 'error' && <p className="text-sm text-rose-600">{status.message}</p>}
        </div>
      )}

      {/* 2. What kind of place (required) */}
      {located && (
        <div>
          <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
            What is it? <span className="font-normal text-gray-400">Pick one</span>
          </p>
          <CategoryPicker value={draft.category} onChange={(category) => set({ category })} />
          <p className="mb-2 mt-4 text-sm font-medium text-gray-700 dark:text-gray-200">
            How keen are you? <span className="font-normal text-gray-400">Optional</span>
          </p>
          <PriorityPicker value={draft.priority || ''} onChange={(priority) => set({ priority })} />
        </div>
      )}

      {/* 3. Optional extras */}
      {located && (
        <div className="rounded-xl ring-1 ring-gray-200 dark:ring-gray-700">
          <button
            type="button"
            aria-expanded={extrasOpen}
            onClick={() => setExtrasOpen((o) => !o)}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3 text-left text-sm font-medium"
          >
            <span>
              Note, photos and links <span className="font-normal text-gray-400">{extrasCount ? `· ${extrasCount} added` : '· optional'}</span>
            </span>
            <ChevronDownIcon className={`h-4 w-4 text-gray-400 transition ${extrasOpen ? 'rotate-180' : ''}`} />
          </button>
          {extrasOpen && (
            <div className="space-y-3 border-t border-gray-100 p-3 dark:border-gray-700">
              <Field label="Note" id="place-notes">
                <textarea
                  id="place-notes"
                  rows={2}
                  className="fluid-input resize-none"
                  placeholder="Why go? “Sunset is best”, “Get the croissant”…"
                  value={draft.notes}
                  onChange={(e) => set({ notes: e.target.value })}
                />
              </Field>
              <ReferenceList refs={draft.refs} onRemove={(id) => set({ refs: draft.refs.filter((r) => r.id !== id) })} />
              <ReferenceAdder onAdd={(r) => setDraft((d) => ({ ...d, refs: [...d.refs, r] }))} />
            </div>
          )}
        </div>
      )}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-gray-100 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-700 dark:bg-gray-800/95">
        <button
          type="submit"
          disabled={cta.disabled}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-primary-500 px-4 text-base font-semibold text-white shadow-sm transition hocus:bg-primary-600 disabled:bg-gray-200 disabled:text-gray-500 disabled:shadow-none dark:disabled:bg-gray-700 dark:disabled:text-gray-400"
        >
          {located && draft.category && <PlusIcon className="h-5 w-5" />}
          {cta.label}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] rounded-xl px-4 text-sm font-medium text-gray-600 hocus:bg-gray-100 dark:text-gray-300 dark:hocus:bg-gray-700"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function Field({ label, id, hint, children }) {
  return (
    <div>
      {id ? (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-600 dark:text-gray-300">
          {label}
        </label>
      ) : (
        <p className="mb-1.5 text-sm font-medium text-gray-600 dark:text-gray-300">{label}</p>
      )}
      {children}
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

/** Everything about one pinned place. */
export function PlaceDetail({ trip, place, onBack }) {
  const { usersById, currentUserId, updatePlace, removePlace } = useStore();
  const days = dayCount(trip);
  const [confirming, setConfirming] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(place.notes || '');
  const user = usersById[place.addedBy];
  const cat = categoryOf(place.category);
  const refs = place.refs || [];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to places"
          className="-ml-2 rounded-lg p-2 text-gray-500 hocus:bg-gray-100 dark:hocus:bg-gray-700"
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 pt-1">
          <p className="text-xs font-medium text-gray-400">
            {cat.emoji} {cat.label}
          </p>
          <h3 className="text-lg font-semibold leading-tight">{place.name}</h3>
          {place.address && <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{place.address}</p>}
          <PlaceTags place={place} />
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <Avatar user={user} size="sm" /> Added by {user?.name || 'someone'}
      </div>

      <div className="flex flex-wrap gap-2">
        <VoteButton trip={trip} place={place} size="lg" />
        <button
          type="button"
          aria-pressed={!!place.visited}
          onClick={() => updatePlace(trip.id, place.id, { visited: place.visited ? null : { by: currentUserId, at: Date.now() } })}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition active:scale-95 ${
            place.visited
              ? 'bg-emerald-500 text-white ring-emerald-500'
              : 'text-gray-600 ring-gray-200 hocus:ring-emerald-300 dark:text-gray-300 dark:ring-gray-700'
          }`}
        >
          <CheckIcon className="h-5 w-5" /> {place.visited ? 'Visited' : 'Mark visited'}
        </button>
      </div>
      {place.votes.length > 0 && (
        <p className="-mt-2 text-xs text-gray-500">♥ Loved by {place.votes.map((id) => usersById[id]?.name || 'someone').join(', ')}</p>
      )}

      <div>
        <p className="mb-1.5 text-sm font-medium text-gray-600 dark:text-gray-300">Must-do or maybe?</p>
        <PriorityPicker value={place.priority || ''} onChange={(priority) => updatePlace(trip.id, place.id, { priority })} />
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-gray-600 dark:text-gray-300">Which day?</p>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {[null, ...Array.from({ length: days }, (_, i) => i + 1)].map((n) => {
            const on = (place.day || null) === n;
            return (
              <button
                key={n ?? 'none'}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  if (on) return;
                  const order = trip.places.filter((p) => p.day === n).reduce((m, p) => Math.max(m, (p.order ?? 0) + 1), 0);
                  updatePlace(trip.id, place.id, { day: n, order });
                }}
                className={`inline-flex min-h-[40px] shrink-0 flex-col items-center justify-center rounded-xl px-3 text-xs font-semibold ring-1 transition ${
                  on
                    ? 'bg-primary-500 text-white ring-primary-500'
                    : 'text-gray-600 ring-gray-200 hocus:ring-primary-300 dark:text-gray-300 dark:ring-gray-700'
                }`}
              >
                {n ? `Day ${n}` : 'Not planned'}
                {n && dayDate(trip, n, { month: 'short', day: 'numeric' }) && (
                  <span className="font-normal opacity-75">{dayDate(trip, n, { month: 'short', day: 'numeric' })}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <Hours trip={trip} place={place} />

      {place.approx && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
          This pin may be a little off. Drag it on the map to fix it.
        </p>
      )}

      {editingNote ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            updatePlace(trip.id, place.id, { notes: note.trim() });
            setEditingNote(false);
          }}
        >
          <textarea className="fluid-input resize-none" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <div className="flex gap-2">
            <button type="submit" className="min-h-[40px] rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white">
              Save note
            </button>
            <button type="button" onClick={() => setEditingNote(false)} className="min-h-[40px] rounded-lg px-3 text-sm text-gray-500">
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditingNote(true)}
          className="block w-full rounded-lg px-3 py-2 text-left text-sm ring-1 ring-gray-200 hocus:ring-primary-300 dark:ring-gray-700"
        >
          {place.notes ? <span className="italic">“{place.notes}”</span> : <span className="text-gray-400">Add a note…</span>}
        </button>
      )}

      <section className="space-y-2">
        <h4 className="text-sm font-medium text-gray-600 dark:text-gray-300">Photos and links</h4>
        <ReferenceList
          refs={refs}
          onRemove={(id) => updatePlace(trip.id, place.id, { refs: refs.filter((r) => r.id !== id) })}
        />
        <ReferenceAdder onAdd={(r) => updatePlace(trip.id, place.id, { refs: [...(place.refs || []), r] })} />
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 dark:border-gray-700">
        <a
          href={mapsLink(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gray-800 px-4 text-sm font-semibold text-white hocus:bg-gray-700 dark:bg-white dark:text-gray-900"
        >
          <MapIcon className="h-4 w-4" /> Directions in Google Maps
        </a>
        {confirming ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                removePlace(trip.id, place.id);
                onBack();
              }}
              className="min-h-[44px] rounded-lg bg-rose-600 px-3 text-sm font-semibold text-white"
            >
              Remove it
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-[44px] rounded-lg px-3 text-sm text-gray-500">
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-rose-600 hocus:bg-rose-50 dark:hocus:bg-rose-900/30"
          >
            <TrashIcon className="h-4 w-4" /> Remove
          </button>
        )}
      </div>
    </div>
  );
}

/** Opening hours: shown nicely with "open now", editable by anyone. */
function Hours({ trip, place }) {
  const { updatePlace } = useStore();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(place.hours || '');
  const lines = prettyHours(place.hours);
  const open = isOpenAt(place.hours);

  if (editing) {
    return (
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          updatePlace(trip.id, place.id, { hours: text.trim() });
          setEditing(false);
        }}
      >
        <label htmlFor="place-hours" className="block text-sm font-medium text-gray-600 dark:text-gray-300">
          Opening hours
        </label>
        <input
          id="place-hours"
          className="fluid-input"
          placeholder="e.g. Mo-Fr 09:00-18:00; Sa 10:00-14:00"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        <p className="text-xs text-gray-400">Write it like “Mo-Fr 09:00-18:00; Sa 10:00-14:00” and we can tell you when it’s open.</p>
        <div className="flex gap-2">
          <button type="submit" className="min-h-[40px] rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white">
            Save hours
          </button>
          <button type="button" onClick={() => setEditing(false)} className="min-h-[40px] rounded-lg px-3 text-sm text-gray-500">
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setText(place.hours || '');
        setEditing(true);
      }}
      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left text-sm ring-1 ring-gray-200 hocus:ring-primary-300 dark:ring-gray-700"
    >
      <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
      {lines.length ? (
        <span className="min-w-0 flex-1">
          {open != null && (
            <span className={`block font-semibold ${open ? 'text-emerald-600' : 'text-rose-600'}`}>{open ? 'Open now' : 'Closed now'}</span>
          )}
          {lines.map((l, i) => (
            <span key={i} className="block text-gray-600 dark:text-gray-300">
              {l}
            </span>
          ))}
        </span>
      ) : (
        <span className="text-gray-400">Add opening hours…</span>
      )}
    </button>
  );
}
