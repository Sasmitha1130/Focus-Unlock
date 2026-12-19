import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  Chrome,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';

export const SettingsPage: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'profile' | 'study' | 'blocking' | 'security'>('profile');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const p = user?.profile;
  const [name, setName] = useState(p?.name || '');
  const [college, setCollege] = useState(p?.college || '');
  const [course, setCourse] = useState(p?.course || '');
  const [semester, setSemester] = useState(p?.semester || '');
  const [academicGoals, setAcademicGoals] = useState(p?.academicGoals || '');
  const [dailyTarget, setDailyTarget] = useState(p?.dailyTarget ?? 75);
  const [focusDuration, setFocusDuration] = useState(p?.focusDuration ?? 25);
  const [allowance, setAllowance] = useState(p?.dailyEntertainmentAllowance ?? 60);
  const [aiTone, setAiTone] = useState(p?.aiTone || 'Encouraging Coach');
  const [themeMode, setThemeMode] = useState<'light' | 'soft-contrast'>(
    p?.themeMode === 'soft-contrast' ? 'soft-contrast' : 'light'
  );

  useEffect(() => {
    if (!p) return;
    setName(p.name || '');
    setCollege(p.college || '');
    setCourse(p.course || '');
    setSemester(p.semester || '');
    setAcademicGoals(p.academicGoals || '');
    setDailyTarget(p.dailyTarget ?? 75);
    setFocusDuration(p.focusDuration ?? 25);
    setAllowance(p.dailyEntertainmentAllowance ?? 60);
    setAiTone(p.aiTone || 'Encouraging Coach');
    setThemeMode(p.themeMode === 'soft-contrast' ? 'soft-contrast' : 'light');
  }, [p]);

  // Restriction state
  const [domainsText, setDomainsText] = useState('youtube.com, instagram.com, reddit.com');
  const [strictMode, setStrictMode] = useState(true);
  const [scheduleStart, setScheduleStart] = useState('08:00');
  const [scheduleEnd, setScheduleEnd] = useState('21:00');
  const [restrictionInfo, setRestrictionInfo] = useState<{
    restrictionStatus: string;
    emergencyUsedThisWeek: number;
    attempts: Array<{ id: string; target: string; reason: string; wasEmergencyAccess: boolean; createdAt: string }>;
  } | null>(null);
  const [emergencyTarget, setEmergencyTarget] = useState('youtube.com');
  const [emergencyReason, setEmergencyReason] = useState('');

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const loadRestrictions = useCallback(async () => {
    try {
      const res = await apiFetch<{
        setting: { blockedDomainsJson: string; strictMode: boolean; scheduleStart: string; scheduleEnd: string } | null;
        attempts: Array<{ id: string; target: string; reason: string; wasEmergencyAccess: boolean; createdAt: string }>;
        progress: { restrictionStatus: string };
        emergencyUsedThisWeek: number;
      }>('/api/restrictions');

      if (res.setting) {
        try {
          const doms = JSON.parse(res.setting.blockedDomainsJson) as string[];
          setDomainsText(doms.join(', '));
        } catch {
          setDomainsText('');
        }
        setStrictMode(res.setting.strictMode);
        setScheduleStart(res.setting.scheduleStart);
        setScheduleEnd(res.setting.scheduleEnd);
      }
      setRestrictionInfo({
        restrictionStatus: res.progress.restrictionStatus,
        emergencyUsedThisWeek: res.emergencyUsedThisWeek,
        attempts: res.attempts,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load restriction settings.');
    }
  }, []);

  useEffect(() => {
    void loadRestrictions();
  }, [loadRestrictions]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      await apiFetch('/api/auth/avatar', { method: 'POST', body: fd });
      await refreshUser();
      setMsg('Profile picture updated!');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Avatar upload failed.');
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          college,
          course,
          semester,
          academicGoals,
          dailyTarget,
          focusDuration,
          dailyEntertainmentAllowance: allowance,
          aiTone,
          themeMode,
        }),
      });
      await refreshUser();
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      setMsg('Profile and preferences saved!');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save profile.');
    }
  };

  const saveRestrictions = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/restrictions', {
        method: 'PUT',
        body: JSON.stringify({
          blockedDomains: domainsText.split(',').map((s) => s.trim()).filter(Boolean),
          strictMode,
          scheduleStart,
          scheduleEnd,
        }),
      });
      await loadRestrictions();
      setMsg('Distraction-control policy updated!');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update blocking policy.');
    }
  };

  const requestEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ grantedMinutes: number; remainingPasses: number; warning?: string }>(
        '/api/restrictions/emergency-access',
        { method: 'POST', body: JSON.stringify({ target: emergencyTarget, reason: emergencyReason }) }
      );
      setEmergencyReason('');
      setMsg(
        `Simulated emergency access granted for ${res.grantedMinutes}m (${res.remainingPasses} left this week). ${res.warning ?? ''}`
      );
      await loadRestrictions();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Emergency access denied');
    }
  };

  const logSimulatedBypass = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ consequence?: string }>('/api/restrictions/bypass-attempt', {
        method: 'POST',
        body: JSON.stringify({
          target: emergencyTarget,
          source: 'WEB_SIMULATION',
          reason: 'Tested blocked site access while target incomplete',
        }),
      });
      setMsg(res.consequence || 'Logged simulated bypass attempt.');
      await loadRestrictions();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to log bypass attempt.');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Password updated successfully.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Password update failed');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword, confirmText: deleteConfirm }),
      });
      await logout();
      navigate('/welcome');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Account deletion failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
          Settings &amp; Distraction Control
        </h1>
        <p className="text-sm text-[#6B6285]">
          Manage profile, avatar, targets, theme, website policies, extension/Android contracts, and security.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'Profile & Academic', icon: User },
          { id: 'study', label: 'Targets, Theme & AI', icon: ShieldCheck },
          { id: 'blocking', label: 'Website & App Blocking', icon: Lock },
          { id: 'security', label: 'Security & Account', icon: KeyRound },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === id ? 'bg-[#7139D8] text-white' : 'bg-white border border-[#ECEAF6] text-[#5C5377]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">{err}</div>}

      {tab === 'profile' && (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-[#ECEAF6]">
            {p?.avatarUrl ? (
              <img
                src={p.avatarUrl}
                alt={p.name}
                className="w-16 h-16 rounded-full object-cover border border-[#ECEAF6]"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#7139D8] to-[#38205F] text-white flex items-center justify-center text-lg font-bold">
                {(p?.name || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F1EBFF] text-[#7139D8] text-xs font-semibold cursor-pointer hover:bg-[#E4D8FF]">
              <Camera className="w-4 h-4" />
              Upload Profile Photo (PNG/JPG/WEBP, max 2MB)
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                onChange={(e) => void handleAvatarUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <form onSubmit={saveProfile} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">College</label>
                <input value={college} onChange={(e) => setCollege(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Course</label>
                <input value={course} onChange={(e) => setCourse(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Semester</label>
                <input value={semester} onChange={(e) => setSemester(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Academic Goals</label>
              <textarea rows={2} value={academicGoals} onChange={(e) => setAcademicGoals(e.target.value)} className="w-full p-3 rounded-xl border border-[#E5E1F2] text-sm" />
            </div>
            <Button type="submit" variant="primary">Save Profile</Button>
          </form>
        </Card>
      )}

      {tab === 'study' && (
        <Card padding="lg">
          <form onSubmit={saveProfile} className="space-y-4 max-w-xl">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Daily Entertainment Unlock Target ({dailyTarget}%)
              </label>
              <input
                type="range"
                min={40}
                max={100}
                step={5}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
                className="w-full accent-[#7139D8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Default Focus Mins</label>
                <input type="number" min={15} max={90} value={focusDuration} onChange={(e) => setFocusDuration(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Daily Break Allowance (mins)</label>
                <input type="number" min={15} max={180} value={allowance} onChange={(e) => setAllowance(Number(e.target.value))} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">AI Coach Tone</label>
                <select value={aiTone} onChange={(e) => setAiTone(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white">
                  <option>Encouraging Coach</option>
                  <option>Strict Accountability</option>
                  <option>Concise Planner</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Surface Theme</label>
                <select value={themeMode} onChange={(e) => setThemeMode(e.target.value as 'light' | 'soft-contrast')} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white">
                  <option value="light">Clean Light (#F7F6FC)</option>
                  <option value="soft-contrast">Soft Contrast Lavender</option>
                </select>
              </div>
            </div>
            <Button type="submit" variant="primary">Save Preferences</Button>
          </form>
        </Card>
      )}

      {tab === 'blocking' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-[#FEF6E6] border border-[#FCE4B4] text-xs text-[#8C5C08] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Honest Technical Boundary:</strong> A web application cannot block all desktop or mobile apps on its own. This dashboard manages real backend policy state (<code>{restrictionInfo?.restrictionStatus}</code>) and serves <code>/api/restrictions/integration-contract</code> for the separate Browser Extension and Android Companion App.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card padding="md">
              <CardHeader title="Restriction Policy" subtitle="Synced via API to extension/mobile clients" />
              <form onSubmit={saveRestrictions} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Blocked Domains (comma separated)</label>
                  <input value={domainsText} onChange={(e) => setDomainsText(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Start Hour</label>
                    <input type="time" value={scheduleStart} onChange={(e) => setScheduleStart(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">End Hour</label>
                    <input type="time" value={scheduleEnd} onChange={(e) => setScheduleEnd(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input type="checkbox" checked={strictMode} onChange={(e) => setStrictMode(e.target.checked)} className="accent-[#7139D8]" />
                  Enable Strict Mode (requires verified tasks to unlock)
                </label>
                <Button type="submit" variant="primary">Save Blocking Policy</Button>
              </form>
            </Card>

            <Card padding="md" className="space-y-4">
              <CardHeader
                title="Emergency Access & Bypass Log"
                subtitle={`Used ${restrictionInfo?.emergencyUsedThisWeek ?? 0} emergency pass(es) this week`}
              />
              <form onSubmit={requestEmergency} className="space-y-3">
                <input value={emergencyTarget} onChange={(e) => setEmergencyTarget(e.target.value)} placeholder="Domain or app name" className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
                <input required value={emergencyReason} onChange={(e) => setEmergencyReason(e.target.value)} placeholder="Reason for temporary emergency access..." className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="secondary" size="sm">Request Emergency Pass</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void logSimulatedBypass()}>
                    Simulate Bypass Warning
                  </Button>
                </div>
              </form>

              <div className="space-y-1.5 pt-2 border-t border-[#ECEAF6] max-h-40 overflow-y-auto">
                {restrictionInfo?.attempts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs p-2 rounded-xl bg-[#FAF9FE] gap-2">
                    <span className="truncate">
                      <strong>{a.target}</strong> — {a.reason}
                    </span>
                    <Badge tone={a.wasEmergencyAccess ? 'gold' : 'red'}>
                      {a.wasEmergencyAccess ? 'Emergency' : 'Bypass'}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card padding="md" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E1633]">
                  <Chrome className="w-4 h-4 text-[#7139D8]" />
                  Browser Extension Architecture
                </span>
                <Badge tone="neutral">Separate Client</Badge>
              </div>
              <p className="text-xs text-[#6B6285]">
                Manifest V3 extension polls <code>/api/restrictions/integration-contract</code> with Bearer JWT and updates declarativeNetRequest rules while <code>RESTRICTED</code>.
              </p>
            </Card>
            <Card padding="md" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E1633]">
                  <Smartphone className="w-4 h-4 text-[#7139D8]" />
                  Android Companion Architecture
                </span>
                <Badge tone="neutral">Separate App</Badge>
              </div>
              <p className="text-xs text-[#6B6285]">
                Kotlin UsageStats / Accessibility service syncs restriction policy from the API to block social &amp; gaming apps on Android devices.
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card padding="lg">
            <form onSubmit={changePassword} className="space-y-4">
              <h2 className="text-base font-bold text-[#1E1633]">Change Password</h2>
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (6+ chars)" className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm" />
              <Button type="submit" variant="primary">Update Password</Button>
            </form>
          </Card>

          <Card padding="lg" className="border-[#FAD0D7] bg-[#FFF8F9]">
            <form onSubmit={handleDeleteAccount} className="space-y-4">
              <h2 className="text-base font-bold text-[#D13A54] flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Delete Account (Permanent)
              </h2>
              <p className="text-xs text-[#6B6285]">
                Enter your password and type <strong>DELETE</strong> to permanently erase your personal account and all associated tasks/evidence. Shared demo accounts are protected.
              </p>
              <input type="password" required value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} placeholder="Confirm password" className="w-full h-10 px-3 rounded-xl border border-[#FAD0D7] bg-white text-sm" />
              <input type="text" required value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder='Type DELETE to confirm' className="w-full h-10 px-3 rounded-xl border border-[#FAD0D7] bg-white text-sm" />
              <Button type="submit" variant="primary" className="!bg-[#D13A54] hover:!bg-[#B82E46]">
                Permanently Delete Account
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
