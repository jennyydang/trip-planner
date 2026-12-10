import { useEffect, useRef, useState } from 'react';
import { MagnifyingGlassIcon, MapPinIcon } from '@heroicons/react/24/outline';

/**
 * Debounced geocoding search box with a results list.
 * `search(query, signal)` must resolve to normalized results (see lib/geocode.js).
 * `manual`: search only on Enter or the Search button (for slow or metered search).
 * `footer`: shown under the results, e.g. a way to add a place by hand.
 */
export function LocationSearch({ search, onSelect, placeholder, autoFocus, id, label, manual = false, busyText, footer }) {
  const [q, setQ] = useState('');
  const [submitted, setSubmitted] = useState(null); // manual mode: the query to run
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const searchRef = useRef(search);
  searchRef.current = search;

  const runQuery = manual ? submitted?.q ?? '' : q;
  useEffect(() => {
    const query = runQuery.trim();
    if (query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    const t = setTimeout(async () => {
      try {
        const r = await searchRef.current(query, ctrl.signal);
        setResults(r);
        setOpen(true);
      } catch (e) {
        if (e.name !== 'AbortError') {
          setError('Search is unavailable right now. Try again in a moment.');
          setResults([]);
          setOpen(true);
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, manual ? 0 : 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [runQuery, submitted, manual]);

  const submit = () => {
    if (q.trim().length >= 2) setSubmitted({ q }); // a new object reruns the same query
  };

  const choose = (r) => {
    onSelect(r);
    setQ('');
    setSubmitted(null);
    setResults([]);
    setOpen(false);
  };

  return (
    <div className="relative">
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-600 dark:text-gray-300">
          {label}
        </label>
      )}
      <div className="relative flex gap-2">
        <div className="relative min-w-0 flex-1">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          id={id}
          className="fluid-input pl-9 pr-9"
          type="search"
          enterKeyHint="search"
          value={q}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder={placeholder}
          onChange={(e) => {
            setQ(e.target.value);
            if (manual) setOpen(false);
          }}
          onFocus={() => results.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (manual && (!submitted || submitted.q !== q)) submit();
              else if (results[0]) choose(results[0]);
            }
            if (e.key === 'Escape') setOpen(false);
          }}
        />
        {loading && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-primary-500">
            <span className="block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          </span>
        )}
        </div>
        {manual && (
          <button
            type="button"
            onClick={submit}
            disabled={loading || q.trim().length < 2}
            className="shrink-0 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white transition hocus:bg-primary-600 disabled:opacity-50"
          >
            Search
          </button>
        )}
      </div>
      {loading && busyText && <p className="mt-1.5 text-xs text-gray-500">{busyText}</p>}
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
      {open && runQuery.trim().length >= 2 && !loading && (
        <ul className="absolute z-20 mt-1.5 max-h-72 w-full overflow-auto rounded-xl bg-white p-1 shadow-2xl ring-1 ring-black/5 dark:bg-gray-800 dark:ring-white/10">
          {results.length === 0 && !error && (
            <li className="px-3 py-2 text-sm text-gray-500">No matches for “{runQuery.trim()}”.</li>
          )}
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lon},${i}`}>
              <button
                type="button"
                onClick={() => choose(r)}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hocus:bg-primary-50 dark:hocus:bg-primary-900/40"
              >
                <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary-500" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{r.displayName}</span>
                </span>
              </button>
            </li>
          ))}
          {footer && <li className="border-t border-gray-100 p-1 pt-1.5 dark:border-gray-700">{footer({ query: runQuery.trim(), close: () => setOpen(false) })}</li>}
        </ul>
      )}
    </div>
  );
}
