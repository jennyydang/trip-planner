import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { categoryOf, useStore } from '../lib/store.jsx';
import { OFFLINE } from '../lib/geocode.js';
import { OfflineBasemap } from './OfflineBasemap.jsx';

// The drawn offline basemap has no street detail, so don't zoom in that far.
const CLOSE_ZOOM = OFFLINE ? 11 : 15;

const pinCache = new Map();
function pinIcon(color, emoji, active = false, { number, visited } = {}) {
  const key = `${color}|${emoji}|${active}|${number}|${visited}`;
  if (!pinCache.has(key)) {
    const size = active ? 44 : 36;
    pinCache.set(
      key,
      L.divIcon({
        iconSize: [size, size * 1.25],
        className: `pin-icon${visited && !active ? ' pin-visited' : ''}`,
        iconAnchor: [size / 2, size * 1.25],
        popupAnchor: [0, -size * 1.1],
        html: `
          <svg width="${size}" height="${size * 1.25}" viewBox="0 0 32 40" style="filter: drop-shadow(0 2px 3px rgb(0 0 0 / .3))">
            <path d="M16 39s13-12.4 13-23A13 13 0 0 0 3 16c0 10.6 13 23 13 23Z" fill="${color}" stroke="white" stroke-width="2"/>
            <circle cx="16" cy="16" r="9" fill="white"/>
            ${
              number != null
                ? `<text x="16" y="20.5" font-size="12" font-weight="700" font-family="system-ui, sans-serif" fill="${color}" text-anchor="middle">${number}</text>`
                : `<text x="16" y="20.5" font-size="12" text-anchor="middle">${emoji}</text>`
            }
            ${visited ? '<circle cx="27" cy="6" r="6" fill="#10b981" stroke="white" stroke-width="1.5"/><path d="M24.2 6.2l1.9 1.9 3.6-3.8" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' : ''}
          </svg>`,
      })
    );
  }
  return pinCache.get(key);
}

const draftIcon = L.divIcon({
  className: 'pin-icon pin-draft',
  iconSize: [40, 50],
  iconAnchor: [20, 50],
  html: `
    <svg width="40" height="50" viewBox="0 0 32 40" style="filter: drop-shadow(0 3px 4px rgb(0 0 0 / .35))">
      <path d="M16 39s13-12.4 13-23A13 13 0 0 0 3 16c0 10.6 13 23 13 23Z" fill="white" stroke="#0ea5e9" stroke-width="3" stroke-dasharray="4 3"/>
      <circle cx="16" cy="16" r="5" fill="#0ea5e9"/>
    </svg>`,
});

/** Keep the map sized to its box (the phone sheet and window resizes change it). */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Fit to the trip's location when the trip changes. */
function FitToTrip({ trip, bottomInset }) {
  const map = useMap();
  const fittedFor = useRef(null);
  useEffect(() => {
    if (fittedFor.current === trip.id) return;
    fittedFor.current = trip.id;
    const pad = { paddingTopLeft: [24, 24], paddingBottomRight: [24, 24 + bottomInset] };
    const pts = trip.places.map((p) => [p.lat, p.lon]);
    if (pts.length >= 2) map.fitBounds(pts, { ...pad, maxZoom: CLOSE_ZOOM });
    else if (trip.location.bbox) map.fitBounds(trip.location.bbox, pad);
    else map.setView([trip.location.lat, trip.location.lon], 12);
  }, [trip, map, bottomInset]);
  return null;
}

/** Show all of `points` whenever `fitKey` changes (e.g. switching itinerary day). */
function FitPoints({ fitKey, points, bottomInset }) {
  const map = useMap();
  useEffect(() => {
    if (!fitKey || !points.length) return;
    const pad = { paddingTopLeft: [32, 60], paddingBottomRight: [32, 24 + bottomInset] };
    if (points.length === 1) map.flyTo(points[0], Math.max(map.getZoom(), CLOSE_ZOOM - 1), { duration: 0.6 });
    else map.flyToBounds(points, { ...pad, maxZoom: CLOSE_ZOOM, duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);
  return null;
}

/** Fly to a point, keeping it above whatever covers the bottom of the map. */
function FlyTo({ target, bottomInset }) {
  const map = useMap();
  const key = target ? `${target.key}|${target.lat}|${target.lon}` : null;
  useEffect(() => {
    if (!target) return;
    const zoom = Math.max(map.getZoom(), CLOSE_ZOOM);
    const p = map.project([target.lat, target.lon], zoom).add([0, bottomInset / 2]);
    map.flyTo(map.unproject(p, zoom), zoom, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function ClickToDraft({ onMapClick }) {
  useMapEvents({
    click: (e) => {
      const t = e.originalEvent?.target;
      if (t && (!t.isConnected || t.closest('.leaflet-popup, .leaflet-marker-icon'))) return;
      onMapClick({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
  });
  return null;
}

const dragEnd = (fn) => ({
  dragend: (e) => {
    const { lat, lng } = e.target.getLatLng();
    fn(lat, lng);
  },
});

export function TripMap({ trip, places, numbers, routeLine, fitKey, selectedId, onSelect, draft, onMapClick, onMoveDraft, onMovePlace, bottomInset = 0 }) {
  const { usersById } = useStore();
  const selected = useMemo(() => places.find((p) => p.id === selectedId) || null, [places, selectedId]);
  const draftAt = draft && Number.isFinite(draft.lat) ? draft : null;
  const target = draftAt
    ? { key: 'draft', lat: draftAt.lat, lon: draftAt.lon, fly: draftAt.fly }
    : selected && { key: selected.id, lat: selected.lat, lon: selected.lon };

  return (
    <MapContainer
      center={[trip.location.lat, trip.location.lon]}
      zoom={12}
      scrollWheelZoom
      maxZoom={OFFLINE ? 13 : 20}
      className={`h-full min-h-[240px]${OFFLINE ? ' offline-map' : ''}`}
    >
      {OFFLINE ? (
        <OfflineBasemap />
      ) : (
        // CARTO Voyager: a clean, Google Maps–like style over OpenStreetMap data (free, no key)
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={20}
          // CORS requests, so the offline cache (service worker) can keep the tiles
          crossOrigin="anonymous"
        />
      )}
      <AutoResize />
      <FitToTrip trip={trip} bottomInset={bottomInset} />
      {/* map taps don't move the view, so only fly for search picks and selections */}
      <FlyTo target={target && (target.key !== 'draft' || target.fly) ? target : null} bottomInset={bottomInset} />
      <FitPoints fitKey={fitKey} points={places.map((p) => [p.lat, p.lon])} bottomInset={bottomInset} />
      <ClickToDraft onMapClick={onMapClick} />
      {routeLine?.length > 1 && (
        <>
          <Polyline positions={routeLine} pathOptions={{ color: 'white', weight: 8, opacity: 0.9 }} interactive={false} />
          <Polyline positions={routeLine} pathOptions={{ color: '#0ea5e9', weight: 4.5, opacity: 0.95 }} interactive={false} />
        </>
      )}
      {places.map((p) => {
        const active = p.id === selectedId;
        const cat = categoryOf(p.category);
        const number = numbers?.[p.id];
        return (
          <Marker
            key={p.id}
            position={[p.lat, p.lon]}
            icon={pinIcon(usersById[p.addedBy]?.color || '#6f7276', cat.emoji, active, { number, visited: !!p.visited })}
            zIndexOffset={active ? 1000 : 0}
            draggable={active}
            eventHandlers={{ click: () => onSelect(p.id), ...(active ? dragEnd((lat, lon) => onMovePlace(p.id, lat, lon)) : {}) }}
            title={p.name}
            alt={p.name}
            keyboard
          />
        );
      })}
      {draftAt && (
        <Marker
          position={[draftAt.lat, draftAt.lon]}
          icon={draftIcon}
          draggable
          zIndexOffset={2000}
          eventHandlers={dragEnd(onMoveDraft)}
          title="New place (drag to move)"
        >
          <Tooltip permanent direction="top" offset={[0, -46]} className="draft-label">
            Not added yet
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
