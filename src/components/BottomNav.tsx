import { NavLink } from 'react-router-dom';
import { IconChart, IconGear, IconHistory, IconHome } from './ui/Icons';

const TABS = [
  { to: '/', label: 'Home', icon: IconHome, end: true },
  { to: '/history', label: 'History', icon: IconHistory },
  { to: '/progress', label: 'Progress', icon: IconChart },
  { to: '/settings', label: 'Settings', icon: IconGear },
];

export function BottomNav() {
  return (
    <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface">
      <ul className="mx-auto flex max-w-[480px]">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${isActive ? 'text-ink' : 'text-muted'}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-7 w-14 place-items-center rounded-full ${isActive ? 'bg-raised' : ''}`}>
                    <Icon size={22} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
