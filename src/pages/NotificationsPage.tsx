import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';

interface NotifItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  isRead: boolean;
  createdAt: string;
}

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotifItem[]>([]);
  const [prefs, setPrefs] = useState({
    deadlines: true,
    focus: true,
    reviews: true,
    rewards: true,
    unlock: true,
  });
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      setErr('');
      const res = await apiFetch<{ notifications: NotifItem[]; preferences: typeof prefs }>(
        '/api/notifications'
      );
      setItems(res.notifications);
      setPrefs(res.preferences);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load notifications.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    setErr('');
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to mark notification read.');
    }
  };

  const markAllRead = async () => {
    setErr('');
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to mark all notifications read.');
    }
  };

  const syncReminders = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ created: number }>('/api/notifications/sync-reminders', {
        method: 'POST',
      });
      setMsg(
        res.created > 0
          ? `Generated ${res.created} new reminder(s) (duplicates skipped automatically).`
          : 'All reminders are already up to date (no duplicates created).'
      );
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to sync reminders.');
    }
  };

  const togglePref = async (key: keyof typeof prefs) => {
    setErr('');
    const prev = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      await apiFetch('/api/notifications/preferences', {
        method: 'PUT',
        body: JSON.stringify(next),
      });
    } catch (e) {
      setPrefs(prev);
      setErr(e instanceof Error ? e.message : 'Failed to save notification preference.');
    }
  };

  const visible = filter === 'unread' ? items.filter((i) => !i.isRead) : items;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Notifications &amp; Reminders
          </h1>
          <p className="text-sm text-[#6B6285]">
            Deduplicated reminders for deadlines, focus sessions, verification results, reviews, and streaks.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void syncReminders()}
          >
            Check Reminders
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<CheckCheck className="w-4 h-4" />}
            onClick={() => void markAllRead()}
          >
            Mark all read
          </Button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="md" className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2 mb-2">
            {(['all', 'unread'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                  filter === f ? 'bg-[#7139D8] text-white' : 'bg-[#F7F6FC] text-[#5C5377]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="text-xs text-[#7C7396] py-8 text-center">No notifications in this view.</p>
          ) : (
            visible.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                  n.isRead ? 'bg-white border-[#ECEAF6]' : 'bg-[#F4EEFF]/60 border-[#DFD2FC]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge tone={n.isRead ? 'neutral' : 'purple'}>{n.type}</Badge>
                    <p className="text-sm font-bold text-[#1E1633]">{n.title}</p>
                  </div>
                  <p className="text-xs text-[#5C5377]">{n.message}</p>
                  <Link
                    to={n.link || '/'}
                    className="text-[11px] font-semibold text-[#7139D8] hover:underline inline-block pt-1"
                  >
                    Open section →
                  </Link>
                </div>

                {!n.isRead && (
                  <Button size="sm" variant="ghost" onClick={() => void markRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            ))
          )}
        </Card>

        <Card padding="md" className="lg:col-span-4 space-y-3">
          <CardHeader
            title="Notification Preferences"
            subtitle="Push alerts planned for extension & mobile clients"
            action={<Bell className="w-4 h-4 text-[#7139D8]" />}
          />
          {(Object.keys(prefs) as Array<keyof typeof prefs>).map((key) => (
            <label
              key={key}
              className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs font-semibold capitalize cursor-pointer"
            >
              <span>{key} alerts</span>
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={() => void togglePref(key)}
                className="accent-[#7139D8]"
              />
            </label>
          ))}
        </Card>
      </div>
    </div>
  );
};
