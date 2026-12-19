import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { apiFetch } from '../../services/api';

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unlocked, setUnlocked] = useState<boolean | undefined>(undefined);

  const loadChromeState = useCallback(async () => {
    try {
      const [notifRes, dashRes] = await Promise.all([
        apiFetch<{ unreadCount: number }>('/api/notifications'),
        apiFetch<{ progress: { isUnlocked: boolean } }>('/api/dashboard'),
      ]);
      setUnreadCount(notifRes.unreadCount);
      setUnlocked(dashRes.progress.isUnlocked);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    void loadChromeState();
  }, [location.pathname, loadChromeState]);

  useEffect(() => {
    const handler = () => void loadChromeState();
    window.addEventListener('fu:data-updated', handler);
    return () => window.removeEventListener('fu:data-updated', handler);
  }, [loadChromeState]);

  return (
    <div className="min-h-screen flex bg-[#F7F6FC] text-[#1E1633]">
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        unreadNotifications={unreadCount}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onOpenMobileMenu={() => setMobileOpen(true)}
          unreadCount={unreadCount}
          restrictionUnlocked={unlocked}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
