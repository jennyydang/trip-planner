import { useEffect, useRef, useState } from 'react';
import { Button } from '@fluid-design/fluid-ui';
import {
  ArrowDownTrayIcon,
  CheckCircleIcon,
  CloudIcon,
  LinkIcon,
  PencilIcon,
  ShareIcon,
  TrashIcon,
  UserPlusIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { inviteLink, navigate, useStore } from '../lib/store.jsx';
import { OFFLINE } from '../lib/geocode.js';
import { canSaveOffline, saveTripOffline } from '../lib/offlineMap.js';
import { Avatar } from './Avatar.jsx';

function Section({ title, children }) {
  return (
    <section className="space-y-3 border-t border-gray-100 pt-4 first:border-0 first:pt-0 dark:border-gray-700">
      <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">{title}</h3>
      {children}
    </section>
  );
}

export function SyncStatus({ className = '' }) {
  const { sync } = useStore();
  if (!sync.enabled) return null;
  const s = {
    synced: ['text-emerald-600', '✓ Everyone sees the latest'],
    syncing: ['text-gray-500', 'Saving…'],
    offline: ['text-amber-600', 'Offline. Changes will sync when you’re back online.'],
    error: ['text-rose-600', 'Can’t reach the server. We’ll keep trying.'],
  }[sync.status];
  return s ? <p className={`text-xs ${s[0]} ${className}`}>{s[1]}</p> : null;
}

function Invite({ trip }) {
  const { sync } = useStore();
  const [copied, setCopied] = useState(false);
  if (!sync.enabled) {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-500 dark:bg-gray-900/40 dark:text-gray-400">
        <CloudIcon className="h-4 w-4 shrink-0" />
        Sharing between phones isn’t switched on yet, so this trip is saved on this device. Use “Act as” to add places for someone else.
      </p>
    );
  }
  const url = inviteLink(trip.id);
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.name, text: `Join “${trip.name}” and add places you want to visit`, url });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this invite link', url);
    }
  };
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Send this link to your group. Everyone who opens it sees the same pins, votes and plans on their own phone, live.
      </p>
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary-500 px-4 text-base font-semibold text-white shadow-sm hocus:bg-primary-600"
      >
        {copied ? <CheckCircleIcon className="h-5 w-5" /> : navigator.share ? <ShareIcon className="h-5 w-5" /> : <LinkIcon className="h-5 w-5" />}
        {copied ? 'Link copied' : 'Share invite link'}
      </button>
      <SyncStatus />
    </div>
  );
}

function OfflineMap({ trip }) {
  const key = `trip-planner:offline:${trip.id}`;
  const [savedAt, setSavedAt] = useState(() => Number(localStorage.getItem(key)) || 0);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const abort = useRef(null);
  useEffect(() => () => abort.current?.abort(), []);
  if (OFFLINE || !canSaveOffline()) return null;

  const run = async () => {
    setError('');
    setProgress({ done: 0, total: 1 });
    abort.current = new AbortController();
    try {
      await saveTripOffline(trip, (done, total) => setProgress({ done, total }), abort.current.signal);
      const now = Date.now();
      localStorage.setItem(key, String(now));
      setSavedAt(now);
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
    } finally {
      setProgress(null);
    }
  };

  return (
    <Section title="Use it offline">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Your places and plans are always saved on this phone. Save the map too, so streets still show with no signal abroad.
      </p>
      {progress ? (
        <div className="space-y-1.5" role="status">
          <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
            <div className="h-full rounded-full bg-primary-500 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
          <p className="text-xs text-gray-500">Saving map… {Math.round((progress.done / progress.total) * 100)}%</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={run}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 hocus:bg-primary-50 dark:text-primary-300 dark:ring-primary-800"
        >
          <ArrowDownTrayIcon className="h-4 w-4" />
          {savedAt ? 'Update offline map' : 'Save map for offline'}
        </button>
      )}
      {savedAt > 0 && !progress && (
        <p className="text-xs text-emerald-600">
          ✓ Map saved {new Date(savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. Save again after adding places in new areas.
        </p>
      )}
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </Section>
  );
}

function RenameSelf({ user, onDone }) {
  const { renameUser } = useStore();
  const [name, setName] = useState(user.name === 'You' ? '' : user.name);
  return (
    <form
      className="flex flex-1 gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) renameUser(user.id, name);
        onDone();
      }}
    >
      <label htmlFor="your-name" className="sr-only">
        Your name
      </label>
      <input id="your-name" className="fluid-input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus enterKeyHint="done" />
      <button type="submit" className="min-h-[40px] rounded-lg bg-primary-500 px-3 text-sm font-semibold text-white">
        Save
      </button>
    </form>
  );
}

export function TripSettings({ trip }) {
  const { usersById, currentUserId, meId, sync, addMember, removeMember, setCurrentUser, deleteTrip } = useStore();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(null);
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
    <div className="space-y-5">
      <Section title="Invite friends">
        <Invite trip={trip} />
      </Section>

      <Section title={`Travelers · ${members.length}`}>
        <ul className="-mx-2 divide-y divide-gray-100 dark:divide-gray-700">
          {members.map((u) => (
            <li key={u.id} className="flex min-h-[56px] items-center gap-3 px-2 py-2">
              <Avatar user={u} />
              {renaming === u.id ? (
                <RenameSelf user={u} onDone={() => setRenaming(null)} />
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-sm font-medium">
                      {u.name}
                      {u.id === meId && <span className="text-xs font-normal text-gray-400">(this phone)</span>}
                      {u.id === currentUserId && u.id !== meId && <span className="text-xs font-normal text-primary-600">(acting as)</span>}
                      {u.id === meId && (
                        <button
                          type="button"
                          aria-label="Change your name"
                          onClick={() => setRenaming(u.id)}
                          className="rounded p-1 text-gray-400 hocus:text-gray-700"
                        >
                          <PencilIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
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
                  {members.length > 1 && u.id !== meId && (
                    <button
                      type="button"
                      aria-label={`Remove ${u.name} from trip`}
                      onClick={() => removeMember(trip.id, u.id)}
                      className="rounded-md p-2 text-gray-300 transition hocus:bg-rose-50 hocus:text-rose-600"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  )}
                </>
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
            placeholder="Add someone without the app"
            enterKeyHint="done"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {/* Fluid's Button always renders type="button", so submit explicitly. */}
          <Button onClick={submit} className="btn-light-primary" iconOnly icon={UserPlusIcon} sr="Add traveler" disabled={!name.trim()} />
        </form>
        <p className="text-xs text-gray-400">Use “Act as” to add places or votes for someone else.</p>
      </Section>

      <OfflineMap trip={trip} />

      <Section title="Delete">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-600 dark:text-gray-300">Delete “{trip.name}” and all its places{sync.enabled ? " for everyone" : ""}?</span>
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
      </Section>
    </div>
  );
}
