import { useEffect, useState } from 'react';
import {
  ArrowLeftIcon,
  ExclamationTriangleIcon,
  MapIcon,
  MapPinIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { CATEGORIES, categoryOf, useStore } from '../lib/store.jsx';
import { OFFLINE, placeSearchMode, searchPlaces } from '../lib/geocode.js';
import { mapsLink } from '../lib/links.js';
import { Avatar } from './Avatar.jsx';
import { LocationSearch } from './LocationSearch.jsx';
import { ReferenceAdder, ReferenceList } from './References.jsx';

export function CategoryPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          onClick={() => onChange(c.id)}
          className={`min-h-[36px] rounded-full px-3 py-1 text-sm font-medium ring-1 transition ${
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

function usePlaceSearchMode() {
  const [mode, setMode] = useState(OFFLINE ? null : 'live');
  useEffect(() => {
    let live = true;
    placeSearchMode().then((m) => live && setMode(m));
    return () => {
      live = false;
    };
  }, []);
  return mode;
}

/** Search for a place, or start one by hand. */
export function AddPlaceSearch({ trip, onPick, onManual }) {
  const mode = usePlaceSearchMode();
  const hint = {
    live: 'Search for a landmark, museum, store, restaurant or address. Or tap the map to drop a pin.',
    claude: 'Claude finds the place for you, so check that the pin lands in the right spot. You can drag it to fix it. Or tap the map to drop a pin.',
    towns: 'This demo can only search towns. Use “Add it yourself” for anything else, or tap the map to drop a pin.',
  }[mode];
  return (
    <div className="space-y-3">
      <LocationSearch
        id="place-search"
        placeholder={mode === 'towns' ? `Search towns near ${trip.location.name}` : 'Times Square, a museum, a store…'}
        manual={mode === 'claude'}
        busyText={mode === 'claude' ? 'Asking Claude…' : undefined}
        search={(q, signal) => searchPlaces(q, trip.location, signal)}
        onSelect={(r) => onPick({ name: r.name, address: r.displayName, lat: r.lat, lon: r.lon, approx: !!r.approx })}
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
 * The place being added. `draft` holds name, address, lat/lon (once known),
 * category, notes and refs. Saving without lat/lon looks the address up;
 * if that fails, the parent asks the user to tap the map.
 */
export function PlaceForm({ draft, setDraft, onSave, onCancel, status }) {
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const located = Number.isFinite(draft.lat);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back"
          className="-ml-2 rounded-lg p-2 text-gray-500 hocus:bg-gray-100 dark:hocus:bg-gray-700"
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </button>
        <h3 className="text-base font-semibold">{located ? 'Add this place' : 'Add a place yourself'}</h3>
      </div>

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
      <Field label="Address" id="place-address" hint={located ? undefined : 'We’ll pin it on the map from this address.'}>
        <input
          id="place-address"
          className="fluid-input"
          autoComplete="street-address"
          placeholder="Street, city"
          value={draft.address}
          onChange={(e) => set({ address: e.target.value, ...(draft.fromSearch ? {} : { lat: undefined, lon: undefined }) })}
        />
      </Field>
      {located && (
        <p className="flex items-start gap-2 rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-800 dark:bg-primary-900/30 dark:text-primary-200">
          <MapPinIcon className="h-4 w-4 shrink-0" />
          {draft.approx
            ? 'Pinned from Claude’s knowledge. If the pin is off, drag it to the right spot.'
            : 'Pinned on the map. Drag the pin if it’s not quite right.'}
        </p>
      )}

      <Field label="Category">
        <CategoryPicker value={draft.category} onChange={(category) => set({ category })} />
      </Field>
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
      <Field label="Photos and links">
        <div className="space-y-2">
          <ReferenceList refs={draft.refs} onRemove={(id) => set({ refs: draft.refs.filter((r) => r.id !== id) })} />
          <ReferenceAdder onAdd={(r) => setDraft((d) => ({ ...d, refs: [...d.refs, r] }))} />
        </div>
      </Field>

      {status?.kind === 'placing' && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          We couldn’t find that address. Tap the map where this place is and we’ll pin it there.
        </p>
      )}
      {status?.kind === 'error' && <p className="text-sm text-rose-600">{status.message}</p>}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-gray-100 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-700 dark:bg-gray-800/95">
        <button
          type="submit"
          disabled={!draft.name.trim() || status?.kind === 'looking'}
          className="min-h-[44px] flex-1 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white transition hocus:bg-primary-600 disabled:opacity-50"
        >
          {status?.kind === 'looking' ? 'Finding it on the map…' : located ? 'Pin it' : 'Find and pin it'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-lg px-4 text-sm font-medium text-gray-600 hocus:bg-gray-100 dark:text-gray-300 dark:hocus:bg-gray-700"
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
  const { usersById, updatePlace, removePlace } = useStore();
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
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <Avatar user={user} size="sm" /> Added by {user?.name || 'someone'}
      </div>

      {place.approx && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
          This pin came from Claude’s knowledge, so it may be a little off. Drag it on the map to fix it.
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
