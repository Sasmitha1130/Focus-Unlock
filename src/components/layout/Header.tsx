import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Flame,
  LogOut,
  Menu,
  Search,
  Settings,
  Timer,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTimer } from '../../context/TimerContext';
import { Badge } from '../ui/Badge';

interface HeaderProps {
  onOpenMobileMenu: () => void;
  unreadCount: number;
  restrictionUnlocked?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileMenu,
  unreadCount,
  restrictionUnlocked,
}) => {
  const { user, searchQuery, setSearchQuery, logout } = useAuth();
  const { running, secondsLeft } = useTimer();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const profile = user?.profile;
  const initials = (profile?.name || user?.email || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#ECEAF6] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 flex-1 max-w-xl min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="p-2 rounded-xl text-[#5C5377] hover:bg-[#F7F6FC] lg:hidden shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#8E85AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search tasks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) navigate('/tasks');
            }}
            placeholder="Search tasks, codes, or subjects..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#F7F6FC] border border-[#ECEAF6] text-sm text-[#1E1633] placeholder:text-[#968DB2] focus:outline-none focus:bg-white focus:border-[#7139D8] focus:ring-2 focus:ring-[#7139D8]/15"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {running && (
          <Link
            to="/focus"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7139D8] text-white text-xs font-bold tabular-nums shadow-xs hover:bg-[#5F2BC2]"
            title="Return to active focus timer"
          >
            <Timer className="w-3.5 h-3.5 animate-pulse" />
            {mm}:{ss}
          </Link>
        )}

        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F6FC] border border-[#ECEAF6] text-xs font-medium text-[#5C5377]">
          <Calendar className="w-3.5 h-3.5 text-[#7139D8]" />
          <span>{formattedDate}</span>
        </div>

        {restrictionUnlocked !== undefined && (
          <Badge
            tone={restrictionUnlocked ? 'green' : 'purple'}
            dot
            className="hidden sm:inline-flex"
          >
            {restrictionUnlocked ? 'Unlocked' : 'Restricted'}
          </Badge>
        )}

        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FEF6E6] border border-[#FCE4B4] text-xs font-semibold text-[#B97B12]">
          <Flame className="w-3.5 h-3.5 text-[#F3B64A]" />
          <span>{profile?.streakDays ?? 0}d Streak</span>
        </div>

        <Link
          to="/notifications"
          aria-label="Notifications"
          className="relative w-10 h-10 rounded-xl bg-[#F7F6FC] border border-[#ECEAF6] flex items-center justify-center text-[#5C5377] hover:text-[#38205F] hover:border-[#D7D0EB]"
        >
          <Bell className="w-4.5 h-4.5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E54861] text-white text-[10px] font-bold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </Link>

        {/* User menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            aria-label="Open account menu"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-[#F7F6FC] cursor-pointer"
          >
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="w-9 h-9 rounded-full object-cover border border-[#ECEAF6]"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7139D8] to-[#38205F] text-white flex items-center justify-center text-xs font-bold">
                {initials}
              </div>
            )}
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-bold text-[#1E1633]">
                {profile?.name || user?.email}
              </p>
              <p className="text-[11px] text-[#7D7499]">
                {profile?.course || user?.role}
              </p>
            </div>
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-[#ECEAF6] shadow-xl p-2 z-50 text-xs">
              <div className="px-3 py-2 border-b border-[#F2F0F9] mb-1">
                <p className="font-bold text-[#1E1633] truncate">{profile?.name}</p>
                <p className="text-[#7C7396] truncate">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[#4B4168] hover:bg-[#F7F6FC] cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                Profile &amp; Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[#4B4168] hover:bg-[#F7F6FC] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={async () => {
                  setMenuOpen(false);
                  await logout();
                  navigate('/welcome');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[#D13A54] hover:bg-[#FEECEF] cursor-pointer mt-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
