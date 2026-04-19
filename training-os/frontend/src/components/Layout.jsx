import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, Dumbbell, HeartPulse,
  Sparkles, Settings, Activity
} from 'lucide-react';

const NAV = [
  { to: '/',         label: 'Dashboard',  icon: LayoutDashboard },
  { to: '/plans',    label: 'Plans',      icon: ClipboardList },
  { to: '/session',  label: 'Session',    icon: Dumbbell },
  { to: '/checkin',  label: 'Check-in',   icon: HeartPulse },
  { to: '/coach',    label: 'AI Coach',   icon: Sparkles },
  { to: '/settings', label: 'Settings',   icon: Settings }
];

export default function Layout({ children }) {
  const loc = useLocation();

  return (
    <div className="min-h-screen flex bg-zinc-950">
      {/* Sidebar */}
      <aside className="w-56 border-r border-zinc-900 flex flex-col">
        <div className="px-5 py-6 border-b border-zinc-900">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-accent/15 border border-accent/40 flex items-center justify-center">
              <Activity className="w-4 h-4 text-accent" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight">Training OS</div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider">Michi</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2 py-3 space-y-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                  isActive
                    ? 'bg-zinc-900 text-zinc-100 border border-zinc-800'
                    : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900/60 border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4" strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-zinc-900 text-[10px] text-zinc-600 mono">
          {new Date().toISOString().slice(0, 10)}
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <div className="max-w-6xl mx-auto px-8 py-8">{children}</div>
      </main>
    </div>
  );
}
