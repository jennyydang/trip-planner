import { useRef, useState } from 'react';
import { LinkIcon, PhotoIcon, XMarkIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { uid } from '../lib/store.jsx';
import { linkLabel, toLink } from '../lib/links.js';
import { shrinkImage } from '../lib/images.js';

/** Photos and links (a TikTok, a blog post, a menu) attached to a place. */
export function ReferenceList({ refs = [], onRemove }) {
  const photos = refs.filter((r) => r.kind === 'image');
  const links = refs.filter((r) => r.kind === 'link');
  if (!refs.length) return null;
  return (
    <div className="space-y-2">
      {photos.length > 0 && (
        <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
          {photos.map((r) => (
            <figure key={r.id} className="relative h-28 w-28 shrink-0 snap-start overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-700">
              <img src={r.url} alt="Reference photo" className="h-full w-full object-cover" />
              {onRemove && <RemoveButton label="Remove photo" onClick={() => onRemove(r.id)} />}
            </figure>
          ))}
        </div>
      )}
      {links.map((r) => (
        <div key={r.id} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 ring-1 ring-gray-900/5 dark:bg-gray-900/40 dark:ring-white/10">
          <LinkIcon className="h-4 w-4 shrink-0 text-gray-400" />
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium text-primary-700 dark:text-primary-300">{linkLabel(r.url)}</span>
            <span className="ml-1.5 text-xs text-gray-400">{r.url.replace(/^https?:\/\/(www\.)?/, '')}</span>
          </a>
          <ArrowTopRightOnSquareIcon className="h-4 w-4 shrink-0 text-gray-300" />
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove ${linkLabel(r.url)} link`}
              onClick={() => onRemove(r.id)}
              className="-mr-1 rounded-md p-1.5 text-gray-400 hocus:bg-rose-50 hocus:text-rose-600"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function RemoveButton({ label, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute right-1 top-1 rounded-full bg-black/55 p-1 text-white hocus:bg-black/75"
    >
      <XMarkIcon className="h-3.5 w-3.5" />
    </button>
  );
}

/** Paste a link or attach a photo. Calls onAdd({ id, kind, url }). */
export function ReferenceAdder({ onAdd }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const addLink = () => {
    const url = toLink(link);
    if (!url) {
      setError('That doesn’t look like a link. Paste the full address, like https://www.tiktok.com/…');
      return;
    }
    onAdd({ id: uid(), kind: 'link', url });
    setLink('');
    setError('');
  };

  const addPhotos = async (files) => {
    setBusy(true);
    setError('');
    try {
      for (const f of files) onAdd({ id: uid(), kind: 'image', url: await shrinkImage(f) });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="ref-link">
          Link
        </label>
        <input
          id="ref-link"
          className="fluid-input"
          type="url"
          inputMode="url"
          enterKeyHint="done"
          placeholder="Paste a TikTok, Instagram or web link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addLink();
            }
          }}
        />
        <button
          type="button"
          onClick={addLink}
          disabled={!link.trim()}
          className="shrink-0 rounded-lg px-3 text-sm font-semibold text-primary-700 ring-1 ring-primary-200 transition hocus:bg-primary-50 disabled:opacity-40 dark:text-primary-300 dark:ring-primary-800"
        >
          Add
        </button>
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 text-sm font-medium text-gray-600 transition hover:border-primary-400 hover:text-primary-700 dark:border-gray-600 dark:text-gray-300">
        <PhotoIcon className="h-5 w-5" />
        {busy ? 'Adding photo…' : 'Add a photo or screenshot'}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => e.target.files?.length && addPhotos([...e.target.files])}
        />
      </label>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
