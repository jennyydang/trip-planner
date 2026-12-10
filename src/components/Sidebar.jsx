import { Menu } from '@fluid-design/fluid-ui';
import { ChevronUpDownIcon, GlobeAltIcon, HomeIcon, MapIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useStore } from '../lib/store.jsx';
import { Avatar } from './Avatar.jsx';

function NavItem({ href, Icon, name, count, isCurrent, onNavigate }) {
  return (
    <a
      href={href}
      onClick={onNavigate}
      aria-current={isCurrent ? 'page' : undefined}
      className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
        isCurrent
          ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
          : 'text-gray-600 hocus:bg-gray-100/60 hocus:text-gray-900 dark:text-gray-300 dark:hocus:bg-gray-800 dark:hocus:text-white'
      }`}
    >
      {Icon && (
        <Icon
          className={`h-5 w-5 shrink-0 ${isCurrent ? 'text-primary-600 dark:text-primary-300' : 'text-gray-400 group-hover:text-gray-500'}`}
        />
      )}
      <span className="truncate">{name}</span>
      {count != null && (
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-xs tabular-nums ${
            isCurrent ? 'bg-primary-100 text-primary-700 dark:bg-primary-800 dark:text-primary-100' : 'bg-gray-100/70 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
          }`}
        >
          {count}
        </span>
      )}
    </a>
  );
}

export function Sidebar({ route, onNewTrip, onNavigate }) {
  const { trips, users, currentUser, setCurrentUser } = useStore();

  return (
    <div className="flex h-full flex-col gap-6 border-r border-gray-100 bg-white px-4 py-5 dark:border-gray-800 dark:bg-gray-900">
      <a href="#/" onClick={onNavigate} className="flex items-center gap-2.5 px-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-500 text-white shadow-sm">
          <GlobeAltIcon className="h-5 w-5" />
        </span>
        <span className="text-base font-semibold tracking-tight">Trip Planner</span>
      </a>

      <nav className="flex min-h-0 flex-1 flex-col gap-6" aria-label="Main">
        <div className="space-y-1">
          <NavItem href="#/" Icon={HomeIcon} name="Dashboard" isCurrent={route.page === 'home'} onNavigate={onNavigate} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between px-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Trips</h2>
            <button
              type="button"
              onClick={onNewTrip}
              aria-label="New trip"
              className="rounded-md p-1 text-gray-400 hocus:bg-gray-100 hocus:text-primary-600 dark:hocus:bg-gray-800"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
            {trips.length === 0 && <p className="px-3 text-sm text-gray-400">No trips yet.</p>}
            {trips.map((t) => (
              <NavItem
                key={t.id}
                href={`#/trips/${t.id}`}
                Icon={MapIcon}
                name={t.name}
                count={t.places.length}
                isCurrent={route.page === 'trip' && route.tripId === t.id}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </div>
      </nav>

      <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
        <p className="mb-2 px-2 text-xs font-medium text-gray-400">Acting as</p>
        <Menu
          className="w-full"
          buttonClassName="w-full justify-start"
          weight="clear"
          menuPositionY="top"
          menuPositionX="start"
          menuClassName="w-full"
          header="Switch traveler"
          sr={`Acting as ${currentUser?.name}. Switch traveler`}
          labelClassName="w-full"
          label={
            <span className="flex w-full items-center gap-2.5">
              <Avatar user={currentUser} size="sm" />
              <span className="truncate text-sm font-medium">{currentUser?.name}</span>
              <ChevronUpDownIcon className="ml-auto h-4 w-4 text-gray-400" />
            </span>
          }
          menus={users.map((u) => ({
            label: u.id === currentUser?.id ? `${u.name} ✓` : u.name,
            onClick: () => setCurrentUser(u.id),
          }))}
        />
      </div>
    </div>
  );
}
