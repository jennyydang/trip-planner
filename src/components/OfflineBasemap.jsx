import { useEffect } from 'react';
import L from 'leaflet';
import { feature } from 'topojson-client';
import { useMap } from 'react-leaflet';
import { loadCities } from '../lib/offlineGeo.js';

// Basemap for the artifact build, which can't load map tiles: country shapes
// (Natural Earth) on a sea-colored background, plus labeled towns (GeoNames)
// that fill in as you zoom.

// Smallest population shown at each zoom level.
const minPopulation = (z) => (z <= 4 ? 2e6 : z <= 5 ? 5e5 : z <= 6 ? 2e5 : z <= 7 ? 8e4 : z <= 8 ? 3e4 : z <= 9 ? 15000 : 5000);
const MAX_LABELS = 60;

export function OfflineBasemap() {
  const map = useMap();

  useEffect(() => {
    let cancelled = false;
    const renderer = L.canvas({ padding: 0.5 });
    const land = L.layerGroup().addTo(map);
    const towns = L.layerGroup().addTo(map);
    map.attributionControl?.addAttribution('Map data: Natural Earth, GeoNames');

    fetch(new URL('geo/countries-10m.json', document.baseURI))
      .then((r) => r.json())
      .then((topo) => {
        if (cancelled) return;
        L.geoJSON(feature(topo, topo.objects.countries), {
          renderer,
          interactive: false,
          style: { color: '#b7c4b0', weight: 1, fillColor: '#f4f1e8', fillOpacity: 1 },
        }).addTo(land);
      })
      .catch(() => {});

    let cities = [];
    const drawTowns = () => {
      towns.clearLayers();
      const b = map.getBounds().pad(0.1);
      const min = minPopulation(map.getZoom());
      const placed = []; // label boxes in screen pixels, biggest towns first
      const fits = (x, y, w, h) => {
        if (placed.some((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y)) return false;
        placed.push({ x, y, w, h });
        return true;
      };
      let n = 0;
      for (const c of cities) {
        if (c.pop < min || n >= MAX_LABELS) break; // sorted by population
        if (!b.contains([c.lat, c.lon])) continue;
        const big = c.pop >= min * 5;
        const pt = map.latLngToContainerPoint([c.lat, c.lon]);
        // Skip towns whose dot and label would overlap a bigger town's.
        if (!fits(pt.x - 4, pt.y - 8, c.name.length * (big ? 7 : 6.2) + 12, 16)) continue;
        n++;
        L.circleMarker([c.lat, c.lon], {
          renderer,
          interactive: false,
          radius: big ? 3.5 : 2.5,
          color: '#fff',
          weight: 1,
          fillColor: '#6b7280',
          fillOpacity: 1,
        })
          .bindTooltip(c.name, {
            permanent: true,
            direction: 'right',
            offset: [4, 0],
            className: `town-label${big ? ' town-label-big' : ''}`,
            interactive: false,
          })
          .addTo(towns);
      }
    };
    loadCities()
      .then((c) => {
        if (cancelled) return;
        cities = c;
        drawTowns();
      })
      .catch(() => {});
    map.on('moveend', drawTowns);

    return () => {
      cancelled = true;
      map.off('moveend', drawTowns);
      map.attributionControl?.removeAttribution('Map data: Natural Earth, GeoNames');
      land.remove();
      towns.remove();
    };
  }, [map]);

  return null;
}
