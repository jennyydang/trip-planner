import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Button } from '@fluid-design/fluid-ui';
import { categoryOf, useStore } from '../lib/store.jsx';
import { OFFLINE, reverseGeocode } from '../lib/geocode.js';
import { OfflineBasemap } from './OfflineBasemap.jsx';

// The drawn offline basemap has no street detail, so don't zoom in that far.
const CLOSE_ZOOM = OFFLINE ? 11 : 15;

const pinCache = new Map();
function pinIcon(color, emoji, active = false) {
  const key = `${color}|${emoji}|${active}`;
  if (!pinCache.has(key)) {
    const size = active ? 44 : 36;
    pinCache.set(
      key,
      L.divIcon({
        className: 'pin-icon',
        iconSize: [size, size * 1.25],
        iconAnchor: [size / 2, size * 1.25],
        popupAnchor: [0, -size * 1.1],
        html: `
          <svg width="${size}" height="${size * 1.25}" viewBox="0 0 32 40" style="filter: drop-shadow(0 2px 3px rgb(0 0 0 / .3))">
            <path d="M16 39s13-12.4 13-23A13 13 0 0 0 3 16c0 10.6 13 23 13 23Z" fill="${color}" stroke="white" stroke-width="2"/>
            <circle cx="16" cy="16" r="9" fill="white"/>
            <text x="16" y="20.5" font-size="12" text-anchor="middle">${emoji}</text>
          </svg>`,
      })
    );
  }
  return pinCache.get(key);
}

const draftIcon = L.divIcon({
  className: 'pin-icon',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  html: '<span style="display:block;width:28px;height:28px;border-radius:9999px;background:rgb(14 165 233 / .25);border:3px solid #0ea5e9;box-shadow:0 0 0 4px white"></span>',
});

/** Fit to the trip's location when the trip changes. */
function FitToTrip({ trip }) {
  const map = useMap();
  const fittedFor = useRef(null);
  useEffect(() => {
    if (fittedFor.current === trip.id) return;
    fittedFor.current = trip.id;
    const pts = trip.places.map((p) => [p.lat, p.lon]);
    if (pts.length >= 2) map.fitBounds(pts, { padding: [48, 48], maxZoom: CLOSE_ZOOM });
    else if (trip.location.bbox) map.fitBounds(trip.location.bbox, { padding: [16, 16] });
    else map.setView([trip.location.lat, trip.location.lon], 12);
  }, [trip, map]);
  return null;
}

function FlyToFocused({ focus }) {
  const map = useMap();
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), CLOSE_ZOOM), { duration: 0.8 });
  }, [focus, map]);
  return null;
}

function ClickToDraft({ onDraft }) {
  useMapEvents({
    click: (e) => {
      // clicks on popup content (e.g. the "Pin this place" button) must not drop a new pin
      // (React may already have removed that popup from the DOM by the time the map sees the click)
      const t = e.originalEvent?.target;
      if (t && (!t.isConnected || t.closest('.leaflet-popup'))) return;
      onDraft({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
  });
  return null;
}

function DraftPin({ draft, onAdd, onCancel }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setInfo(null);
    reverseGeocode(draft.lat, draft.lon, ctrl.signal)
      .then((r) => {
        setInfo(r);
        setLabel(r?.name || '');
      })
      .catch(() => {})
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [draft]);

  const name = label.trim() || info?.name || 'Dropped pin';
  return (
    <Marker position={[draft.lat, draft.lon]} icon={draftIcon} eventHandlers={{ add: (e) => e.target.openPopup() }}>
      <Popup closeButton={false} minWidth={220}>
        <div className="space-y-2 font-sans">
          {loading ? (
            <p className="text-sm font-semibold text-gray-800">Looking up this spot…</p>
          ) : (
            <input
              aria-label="Place name"
              className="fluid-input !text-gray-800"
              placeholder="Name this place"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
          )}
          {info?.displayName && <p className="line-clamp-2 text-xs text-gray-500">{info.displayName}</p>}
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              className="btn-primary"
              disabled={loading}
              onClick={() =>
                onAdd({
                  name,
                  address: info?.displayName || `${draft.lat.toFixed(5)}, ${draft.lon.toFixed(5)}`,
                  lat: draft.lat,
                  lon: draft.lon,
                })
              }
            >
              Pin this place
            </Button>
            <Button size="sm" weight="clear" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </div>
      </Popup>
    </Marker>
  );
}

function PlaceMarker({ place, user, active, onSelect, onRemove }) {
  const ref = useRef(null);
  const cat = categoryOf(place.category);
  useEffect(() => {
    if (!active) return;
    // wait a tick so react-leaflet has bound the <Popup> to a freshly added marker
    const t = setTimeout(() => ref.current?.openPopup(), 50);
    return () => clearTimeout(t);
  }, [active]);
  return (
    <Marker
      ref={ref}
      position={[place.lat, place.lon]}
      icon={pinIcon(user?.color || '#6f7276', cat.emoji, active)}
      zIndexOffset={active ? 1000 : 0}
      eventHandlers={{ click: () => onSelect(place.id) }}
      title={place.name}
      alt={place.name}
    >
      <Popup minWidth={220}>
        <div className="space-y-1.5 font-sans">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
            {cat.emoji} {cat.label}
          </p>
          <p className="text-sm font-semibold text-gray-800">{place.name}</p>
          {place.address && <p className="line-clamp-2 text-xs text-gray-500">{place.address}</p>}
          {place.notes && <p className="text-xs italic text-gray-600">“{place.notes}”</p>}
          <div className="flex items-center justify-between pt-1">
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: user?.color }} />
              Added by {user?.name || 'someone'}
            </span>
            <button type="button" onClick={() => onRemove(place.id)} className="text-xs font-medium text-rose-600 hover:underline">
              Remove
            </button>
          </div>
        </div>
      </Popup>
    </Marker>
  );
}

export function TripMap({ trip, places, selectedId, onSelect, onAddPlace, onRemovePlace }) {
  const { usersById } = useStore();
  const [draft, setDraft] = useState(null);
  const focus = useMemo(() => places.find((p) => p.id === selectedId) || null, [places, selectedId]);

  return (
    <MapContainer
      center={[trip.location.lat, trip.location.lon]}
      zoom={12}
      scrollWheelZoom
      maxZoom={OFFLINE ? 13 : 19}
      className={`h-full min-h-[360px]${OFFLINE ? ' offline-map' : ''}`}
    >
      {OFFLINE ? (
        <OfflineBasemap />
      ) : (
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
      )}
      <FitToTrip trip={trip} />
      <FlyToFocused focus={focus} />
      <ClickToDraft
        onDraft={(d) => {
          onSelect(null);
          setDraft(d);
        }}
      />
      {places.map((p) => (
        <PlaceMarker
          key={p.id}
          place={p}
          user={usersById[p.addedBy]}
          active={p.id === selectedId}
          onSelect={onSelect}
          onRemove={onRemovePlace}
        />
      ))}
      {draft && (
        <DraftPin
          draft={draft}
          onCancel={() => setDraft(null)}
          onAdd={(place) => {
            setDraft(null);
            onAddPlace(place);
          }}
        />
      )}
    </MapContainer>
  );
}
