# Trip Planner

Plan trips together: create a trip, pick a destination, see it on a map, add your travel crew, and pin every place you want to visit.

Built with **Vite + React**, styled with **[Fluid UI](https://fluid-design.io/docs/)** (`@fluid-design/fluid-ui` on Tailwind CSS 3), and mapped with **Leaflet + OpenStreetMap**.

## Features

- **Dashboard.** Sidebar navigation, stat cards, and a card for each trip, built in Fluid's dashboard style. Light and dark mode.
- **Create a trip.** A Fluid `Dialog` with a destination search, a trip name, and start and end dates.
- **Trip map.** The map fits to the destination's bounds. Each place gets a pin in the color of the traveler who added it, with an emoji for its category.
- **Multiple travelers.** Add people to a trip by name, then use "Act as" (or the sidebar switcher) to choose who you're adding places as. Each place records who added it, and you can filter the list by traveler.
- **Add places** in two ways:
  - Search for points of interest. Results are biased to the trip's area.
  - Click anywhere on the map to drop a pin. The place name is looked up automatically (reverse geocoding).
  
  Each place has a category and an optional note. Selecting a place in the list flies the map to it.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## How it works

| Area | File |
| --- | --- |
| App state (trips, travelers, places), localStorage save, sync between tabs, hash router | `src/lib/store.jsx` |
| Geocoding with Nominatim, limited to 1 request per second | `src/lib/geocode.js` |
| Map, pins, and drop-a-pin | `src/components/TripMap.jsx` |
| Dashboard layout | `src/App.jsx`, `src/components/Sidebar.jsx` |
| Pages | `src/pages/Home.jsx`, `src/pages/Trip.jsx` |

### About "multiple users"

There is no backend yet. Data is stored in the browser's `localStorage`, and changes appear live in other tabs of the same browser. Travelers are profiles within that browser, and you switch between them with **Act as**. To share a trip across devices, replace the actions in `src/lib/store.jsx` with calls to a real backend, such as Supabase, Firebase, or your own API. The components only use `useStore()`, so they won't need to change.

### Map and geocoding services

Map tiles come from `tile.openstreetmap.org` and search results from `nominatim.openstreetmap.org`. Both are free community services with [usage policies](https://operations.osmfoundation.org/policies/). They are fine for development and light personal use. For production, switch to a hosted provider such as MapTiler, Stadia, or Mapbox by changing the `TileLayer` URL and `src/lib/geocode.js`.
