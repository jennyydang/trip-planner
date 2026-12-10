import { useEffect, useState } from 'react';
import { Button, useModal } from '@fluid-design/fluid-ui';
import { Bars3Icon, ChevronLeftIcon, MoonIcon, PlusIcon, SignalSlashIcon, SunIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useRoute, useStore } from './lib/store.jsx';
import { formatDateRange } from './lib/format.js';
import { Sidebar } from './components/Sidebar.jsx';
import { CreateTripDialog } from './components/CreateTripDialog.jsx';
import { Home } from './pages/Home.jsx';
import { Trip } from './pages/Trip.jsx';
import { Join } from './pages/Join.jsx';

function useDarkMode() {
  const [dark, setDark] = useState(
    () => localStorage.getItem('trip-planner:theme') === 'dark' ||
      (!localStorage.getItem('trip-planner:theme') && window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('trip-planner:theme', dark ? 'dark' : 'light');
  }, [dark]);
  return [dark, setDark];
}

export default function App() {
  const route = useRoute();
  const { trips, currentUser, online } = useStore();
  const [presentCreateTrip] = useModal(CreateTripDialog);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dark, setDark] = useDarkMode();

  const trip = route.page === 'trip' ? trips.find((t) => t.id === route.tripId) : null;
  const openNewTrip = () => {
    setDrawerOpen(false);
    presentCreateTrip({});
  };

  useEffect(() => {
    document.title = trip ? `${trip.name} · Trip Planner` : 'Trip Planner';
  }, [trip]);

  const sidebar = <Sidebar route={route} onNewTrip={openNewTrip} onNavigate={() => setDrawerOpen(false)} />;

  return (
    <div className="flex h-full">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            {sidebar}
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-5 rounded-md p-1 text-gray-400 hocus:bg-gray-100"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className={`flex min-w-0 flex-1 flex-col ${trip ? 'overflow-hidden lg:overflow-y-auto' : 'overflow-y-auto'}`}>
        <header className="sticky top-0 z-10 border-b border-gray-100 bg-white/80 backdrop-blur dark:border-gray-800 dark:bg-gray-900/80">
          <div className={`flex items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8 lg:py-4 ${trip ? 'py-2' : 'py-3'}`}>
            <Button
              className="lg:hidden"
              weight="clear"
              iconOnly
              icon={Bars3Icon}
              sr="Open navigation"
              onClick={() => setDrawerOpen(true)}
            />
            {trip && (
              <a
                href="#/"
                aria-label="Back to dashboard"
                className="hidden rounded-lg p-1.5 text-gray-400 hocus:bg-gray-100 hocus:text-gray-700 lg:block dark:hocus:bg-gray-800"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </a>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
                {trip ? trip.name : route.page === 'join' ? 'Join a trip' : `Welcome back, ${currentUser?.name}`}
              </h1>
              <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                {trip
                  ? `${trip.location.name} · ${formatDateRange(trip.startDate, trip.endDate)}`
                  : route.page === 'join'
                    ? 'Plan it together with your group.'
                    : 'Plan trips together and pin every place you want to visit.'}
              </p>
            </div>
            {!online && (
              <span
                role="status"
                title="You're offline. Everything still works, and changes are saved on this phone."
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
              >
                <SignalSlashIcon className="h-3.5 w-3.5" /> Offline
              </span>
            )}
            <Button
              weight="clear"
              iconOnly
              icon={dark ? SunIcon : MoonIcon}
              sr={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setDark(!dark)}
            />
            <Button className={`btn-bold-primary ${trip ? 'hidden lg:flex' : ''}`} iconStart={PlusIcon} onClick={openNewTrip}>
              <span className="hidden sm:inline">New trip</span>
              <span className="sm:hidden">New</span>
            </Button>
          </div>
        </header>

        {/* On phones a trip is a full-screen map with a sheet, so it gets no padding or page scroll */}
        <main className={trip ? 'relative min-h-0 flex-1 lg:px-8 lg:py-6' : 'flex-1 px-4 py-6 sm:px-6 lg:px-8'}>
          {route.page === 'trip' ? (
            <Trip key={route.tripId} tripId={route.tripId} />
          ) : route.page === 'join' ? (
            <Join tripId={route.tripId} />
          ) : (
            <Home onNewTrip={openNewTrip} />
          )}
        </main>
      </div>
    </div>
  );
}
