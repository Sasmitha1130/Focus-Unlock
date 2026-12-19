import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckSquare,
  CalendarClock,
  Timer,
  Sparkles,
  FileCheck2,
  Trophy,
  Users,
  BarChart3,
  Bell,
  Settings,
  LockOpen,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  unreadNotifications: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onClose,
  collapsed,
  onToggleCollapse,
  unreadNotifications,
}) => {
  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/planner', label: 'Smart Planner', icon: CalendarClock },
    { to: '/focus', label: 'Focus Mode', icon: Timer },
    { to: '/assistant', label: 'AI Study Assistant', icon: Sparkles },
    { to: '/evidence', label: 'Evidence & Reviews', icon: FileCheck2 },
    { to: '/rewards', label: 'Rewards', icon: Trophy },
    { to: '/groups', label: 'Groups & Friends', icon: Users },
    { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1E1633]/35 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 bg-white border-r border-[#ECEAF6] flex flex-col justify-between transition-all duration-200 ease-out shrink-0 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        } w-64 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 overflow-y-auto flex-1">
          {/* Top Brand + Collapse */}
          <div className="flex items-center justify-between mb-6 px-1">
            <NavLink
              to="/"
              onClick={onClose}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7139D8] to-[#38205F] flex items-center justify-center text-white shadow-md shadow-[#7139D8]/25 shrink-0">
                <LockOpen className="w-4.5 h-4.5" strokeWidth={2.3} />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <span className="text-[16px] font-extrabold tracking-tight text-[#38205F] block leading-tight truncate">
                    Focus Unlock
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8C82A8] block">
                    Student Workspace
                  </span>
                </div>
              )}
            </NavLink>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation"
              className="p-1.5 rounded-lg text-[#6B6285] hover:bg-[#F7F6FC] lg:hidden"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex p-1.5 rounded-lg text-[#7C7396] hover:bg-[#F7F6FC] hover:text-[#38205F] cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {!collapsed && (
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9A91B5]">
              Navigation
            </p>
          )}

          <nav className="space-y-1">
            {navItems.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onClose}
                title={collapsed ? label : undefined}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-[#F1EBFF] text-[#7139D8] font-semibold shadow-[inset_0_0_0_1px_rgba(113,57,216,0.12)]'
                      : 'text-[#5C5377] hover:bg-[#F7F6FC] hover:text-[#38205F]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          isActive ? 'text-[#7139D8]' : 'text-[#847B9E]'
                        }`}
                        strokeWidth={isActive ? 2.2 : 1.9}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </div>
                    {!collapsed && badge !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-[#7139D8] text-white text-[10px] font-bold">
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
};
