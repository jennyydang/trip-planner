// Builds the bundled map data used by the artifact build (VITE_OFFLINE=1),
// where OpenStreetMap tiles and Nominatim can't be reached.
// Country outlines: Natural Earth via world-atlas. Cities: GeoNames via all-the-cities.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const cities = require('all-the-cities');
const iso = require('i18n-iso-countries');
iso.registerLocale(require('i18n-iso-countries/langs/en.json'));

const out = new URL('../public-offline/geo/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const MIN_POPULATION = 5000;
const rows = cities
  .filter((c) => c.population >= MIN_POPULATION && c.name)
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.country, +c.loc.coordinates[1].toFixed(4), +c.loc.coordinates[0].toFixed(4), c.population]);
const countries = {};
for (const r of rows) countries[r[1]] ??= iso.getName(r[1], 'en') || r[1];
fs.writeFileSync(new URL('cities.json', out), JSON.stringify({ countries, cities: rows }));
fs.copyFileSync(require.resolve('world-atlas/countries-10m.json'), new URL('countries-10m.json', out));
console.log(`Wrote ${rows.length} cities and country outlines to public-offline/geo/`);
