import { useState } from 'react';
import { AdjustmentsHorizontalIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { CATEGORIES, PRIORITIES, useStore } from '../lib/store.jsx';

export const EMPTY_FILTERS = { types: [], people: [], priority: '', visited: '', sort: 'newest' };

export const SORTS = [
  { id: 'newest', label: 'Newest' },
  { id: 'loved', label: 'Most loved' },
  { id: 'must', label: 'Must-do first' },
  { id: 'name', label: 'A–Z' },
];

export function activeFilterCount(f) {
  return f.types.length + f.people.length + (f.priority ? 1 : 0) + (f.visited ? 1 : 0);
}

export function applyFilters(places, f) {
  const out = places.filter(
    (p) =>
      (!f.types.length || f.types.includes(p.category)) &&
      (!f.people.length || f.people.includes(p.addedBy)) &&
      (!f.priority || (f.priority === 'none' ? !p.priority : p.priority === f.priority)) &&
      (!f.visited || (f.visited === 'yes' ? !!p.visited : !p.visited))
  );
  const rank = { must: 0, maybe: 2 };
  const by = {
    newest: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    loved: (a, b) => b.votes.length - a.votes.length || (b.createdAt || 0) - (a.createdAt || 0),
    must: (a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || b.votes.length - a.votes.length,
    name: (a, b) => a.name.localeCompare(b.name),
  }[f.sort || 'newest'];
  return out.sort(by);
}

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function Chip({ active, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition ${
        active
          ? 'bg-gray-800 text-white ring-gray-800 dark:bg-white dark:text-gray-900 dark:ring-white'
          : 'bg-white text-gray-600 ring-gray-200 hocus:ring-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700'
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** Filter + sort controls above the places list. The quick type chips are always visible. */
export function PlaceFilters({ trip, filters, setFilters }) {
  const { usersById } = useStore();
  const [open, setOpen] = useState(false);
  const set = (p) => setFilters((f) => ({ ...f, ...p }));
  const n = activeFilterCount(filters);
  const members = trip.memberIds.map((id) => usersById[id]).filter(Boolean);
  const usedTypes = CATEGORIES.filter((c) => trip.places.some((p) => p.category === c.id));

  return (
    <div className="space-y-2">
      <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1" aria-label="Filter places">
        <Chip active={open || n > 0} onClick={() => setOpen((o) => !o)}>
          <AdjustmentsHorizontalIcon className="h-4 w-4" />
          Filters{n > 0 && ` · ${n}`}
        </Chip>
        {usedTypes.map((c) => (
          <Chip key={c.id} active={filters.types.includes(c.id)} onClick={() => set({ types: toggle(filters.types, c.id) })}>
            <span aria-hidden>{c.emoji}</span>
            {c.label}
          </Chip>
        ))}
      </div>

      {open && (
        <div className="space-y-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-gray-900/40 dark:ring-white/10">
          <Group label="Sort by">
            {SORTS.map((s) => (
              <Chip key={s.id} active={filters.sort === s.id} onClick={() => set({ sort: s.id })}>
                {s.label}
              </Chip>
            ))}
          </Group>
          {members.length > 1 && (
            <Group label="Added by">
              {members.map((u) => (
                <Chip key={u.id} active={filters.people.includes(u.id)} onClick={() => set({ people: toggle(filters.people, u.id) })}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: u.color }} />
                  {u.name}
                </Chip>
              ))}
            </Group>
          )}
          <Group label="Type">
            {CATEGORIES.map((c) => (
              <Chip key={c.id} active={filters.types.includes(c.id)} onClick={() => set({ types: toggle(filters.types, c.id) })}>
                <span aria-hidden>{c.emoji}</span>
                {c.label}
              </Chip>
            ))}
          </Group>
          <Group label="Tag">
            {PRIORITIES.map((p) => (
              <Chip key={p.id} active={filters.priority === p.id} onClick={() => set({ priority: filters.priority === p.id ? '' : p.id })}>
                <span aria-hidden>{p.emoji}</span>
                {p.label}
              </Chip>
            ))}
            <Chip active={filters.priority === 'none'} onClick={() => set({ priority: filters.priority === 'none' ? '' : 'none' })}>
              Not tagged
            </Chip>
          </Group>
          <Group label="Visited">
            <Chip active={filters.visited === 'no'} onClick={() => set({ visited: filters.visited === 'no' ? '' : 'no' })}>
              Still to see
            </Chip>
            <Chip active={filters.visited === 'yes'} onClick={() => set({ visited: filters.visited === 'yes' ? '' : 'yes' })}>
              ✓ Visited
            </Chip>
          </Group>
          <div className="flex justify-between pt-1">
            <button
              type="button"
              disabled={!n && filters.sort === 'newest'}
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="min-h-[40px] rounded-lg px-2 text-sm font-medium text-gray-500 disabled:opacity-40"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-gray-800 px-4 text-sm font-semibold text-white dark:bg-white dark:text-gray-900"
            >
              <XMarkIcon className="h-4 w-4" /> Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Group({ label, children }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
