import { HeartIcon as HeartOutline } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolid } from '@heroicons/react/24/solid';
import { priorityOf, useStore } from '../lib/store.jsx';
import { isOpenAt } from '../lib/hours.js';

/** Heart a place. Shows how many people love it. */
export function VoteButton({ trip, place, size = 'md' }) {
  const { currentUserId, toggleVote, usersById } = useStore();
  const mine = place.votes.includes(currentUserId);
  const n = place.votes.length;
  const names = place.votes.map((id) => usersById[id]?.name).filter(Boolean);
  const Icon = mine ? HeartSolid : HeartOutline;
  return (
    <button
      type="button"
      aria-pressed={mine}
      aria-label={`${mine ? 'Unlove' : 'Love'} ${place.name}${n ? `, loved by ${names.join(', ')}` : ''}`}
      title={names.length ? `Loved by ${names.join(', ')}` : 'Love this place'}
      onClick={(e) => {
        e.stopPropagation();
        toggleVote(trip.id, place.id);
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full font-semibold tabular-nums transition active:scale-90 ${
        size === 'lg' ? 'min-h-[44px] px-4 text-sm ring-1' : 'min-h-[44px] min-w-[44px] px-2 text-xs'
      } ${
        mine
          ? 'text-rose-600 ring-rose-200 dark:text-rose-400 dark:ring-rose-900'
          : 'text-gray-400 ring-gray-200 hocus:text-rose-500 dark:ring-gray-700'
      }`}
    >
      <Icon className={size === 'lg' ? 'h-5 w-5' : 'h-5 w-5'} />
      {size === 'lg' ? (mine ? 'Loved' : 'Love it') : n > 0 && n}
      {size === 'lg' && n > 0 && <span className="text-gray-400">· {n}</span>}
    </button>
  );
}

/** Small tags shown under a place's name: must-do / maybe, the day it's planned on, visited, open now. */
export function PlaceTags({ place, showDay = true }) {
  const pr = priorityOf(place.priority);
  const open = place.hours ? isOpenAt(place.hours) : null;
  const tags = [];
  if (place.visited) tags.push(<Tag key="v" tone="emerald">✓ Visited</Tag>);
  if (pr) tags.push(<Tag key="p" tone={pr.id === 'must' ? 'amber' : 'gray'}>{pr.emoji} {pr.short}</Tag>);
  if (showDay && place.day) tags.push(<Tag key="d" tone="sky">Day {place.day}</Tag>);
  if (open != null && !place.visited) tags.push(<Tag key="o" tone={open ? 'emerald' : 'rose'}>{open ? 'Open now' : 'Closed now'}</Tag>);
  if (!tags.length) return null;
  return <span className="mt-1 flex flex-wrap gap-1">{tags}</span>;
}

const TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200',
  amber: 'bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200',
  gray: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200',
};

export function Tag({ tone = 'gray', children }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${TONES[tone]}`}>{children}</span>;
}
