import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTimer, type TimerMode } from '../context/TimerContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';

interface FocusSessionItem {
  id: string;
  mode: string;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  startedAt: string;
  task?: { code: string; title: string } | null;
}

const MODES: Array<{ id: TimerMode; label: string; mins: number }> = [
  { id: 'POMODORO', label: 'Pomodoro (25m)', mins: 25 },
  { id: 'SHORT_BREAK', label: 'Short Break (5m)', mins: 5 },
  { id: 'LONG_BREAK', label: 'Long Break (15m)', mins: 15 },
  { id: 'CUSTOM', label: 'Focused Block (40m)', mins: 40 },
];

export const FocusModePage: React.FC = () => {
  const { refreshUser } = useAuth();
  const timer = useTimer();
  const [distractionFree, setDistractionFree] = useState(false);
  const [tasks, setTasks] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [sessions, setSessions] = useState<FocusSessionItem[]>([]);
  const [stats, setStats] = useState({ completedCount: 0, totalMinutes: 0, avgDuration: 0 });
  const [customDraft, setCustomDraft] = useState(timer.plannedMinutes);

  useEffect(() => {
    setCustomDraft(timer.plannedMinutes);
  }, [timer.plannedMinutes]);

  const loadData = useCallback(async () => {
    const [tRes, fRes] = await Promise.all([
      apiFetch<{ tasks: Array<{ id: string; code: string; title: string }> }>('/api/tasks'),
      apiFetch<{
        sessions: FocusSessionItem[];
        stats: { completedCount: number; totalMinutes: number; avgDuration: number };
      }>('/api/focus/sessions'),
    ]);
    setTasks(tRes.tasks);
    if (!timer.selectedTaskId && tRes.tasks[0]) {
      timer.setSelectedTaskId(tRes.tasks[0].id);
    }
    setSessions(fRes.sessions);
    setStats(fRes.stats);
  }, [timer]);

  useEffect(() => {
    void loadData();
    const handler = () => {
      void loadData();
      void refreshUser();
    };
    window.addEventListener('fu:data-updated', handler);
    return () => window.removeEventListener('fu:data-updated', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalSecs = timer.plannedMinutes * 60;
  const pct = totalSecs > 0 ? ((totalSecs - timer.secondsLeft) / totalSecs) * 100 : 0;
  const mm = String(Math.floor(timer.secondsLeft / 60)).padStart(2, '0');
  const ss = String(timer.secondsLeft % 60).padStart(2, '0');
  const elapsedMins = Math.floor(timer.elapsedSeconds / 60);

  const size = 260;
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.max(0, Math.min(100, pct)) / 100) * circ;
  const cycleCount = stats.completedCount % 4;

  return (
    <div
      className={
        distractionFree
          ? 'fixed inset-0 z-50 bg-[#F7F6FC] p-6 overflow-y-auto flex flex-col items-center justify-center'
          : 'space-y-6'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full max-w-5xl">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Focus Mode
          </h1>
          <p className="text-sm text-[#6B6285]">
            Timer persists across page switches and browser refreshes. Only elapsed sessions count.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={
            distractionFree ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )
          }
          onClick={() => setDistractionFree((d) => !d)}
        >
          {distractionFree ? 'Exit Distraction-Free' : 'Distraction-Free View'}
        </Button>
      </div>

      {timer.lastNotice && (
        <div className="w-full max-w-5xl p-3.5 rounded-2xl bg-[#E8F8F1] border border-[#BBEAD6] text-xs font-semibold text-[#1A8F63] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {timer.lastNotice}
          </span>
          <button
            type="button"
            onClick={timer.clearNotice}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-5xl items-start">
        <Card
          padding="lg"
          className="lg:col-span-7 flex flex-col items-center text-center bg-gradient-to-b from-white via-[#FBF9FF] to-[#F3EEFF]/60"
        >
          <div className="flex flex-wrap justify-center gap-2 mb-5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => timer.selectMode(m.id, m.mins)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  timer.mode === m.id
                    ? 'bg-[#7139D8] text-white'
                    : 'bg-white border border-[#E5E1F2] text-[#5C5377]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-3 gap-2 mb-6">
            <select
              aria-label="Link task to focus session"
              value={timer.selectedTaskId}
              onChange={(e) => timer.setSelectedTaskId(e.target.value)}
              className="sm:col-span-2 h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs font-semibold"
            >
              <option value="">General Study Session</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}: {t.title}
                </option>
              ))}
            </select>
            <input
              type="number"
              aria-label="Custom duration in minutes"
              min={1}
              max={120}
              value={customDraft}
              onChange={(e) => {
                const v = Math.max(1, Math.min(120, Number(e.target.value) || 1));
                setCustomDraft(v);
                timer.selectMode('CUSTOM', v);
              }}
              className="h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs font-semibold"
              title="Custom minutes"
            />
          </div>

          {/* Circular Ring */}
          <div className="relative flex items-center justify-center mb-5">
            <div className="absolute w-56 h-56 rounded-full bg-gradient-to-tr from-[#24B47E]/15 via-[#7139D8]/15 to-[#A982F5]/20 blur-2xl" />
            <svg width={size} height={size} className="-rotate-90 relative">
              <defs>
                <linearGradient id="timerRing" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#24B47E" />
                  <stop offset="50%" stopColor="#7139D8" />
                  <stop offset="100%" stopColor="#A982F5" />
                </linearGradient>
              </defs>
              <circle cx={size / 2} cy={size / 2} r={r} fill="white" stroke="#EFEAF9" strokeWidth={stroke} />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="url(#timerRing)"
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-extrabold text-[#1E1633] tabular-nums">
                {mm}:{ss}
              </span>
              <span className="text-xs font-semibold text-[#7C7396] mt-1">
                {timer.running ? 'Deep Focus Active' : timer.elapsedSeconds > 0 ? 'Paused' : timer.mode.replace('_', ' ')}
              </span>
              <span className="text-[11px] text-[#8C82A8] mt-0.5">
                Elapsed: {elapsedMins}m {timer.elapsedSeconds % 60}s
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-5">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`w-2.5 h-2.5 rounded-full ${
                  i < cycleCount ? 'bg-[#7139D8]' : 'bg-[#E2DCF3]'
                }`}
              />
            ))}
            <span className="text-[11px] text-[#7C7396] ml-1">
              {cycleCount}/4 before Long Break
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="outline"
              size="md"
              onClick={timer.reset}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Reset
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="px-8 rounded-full"
              onClick={timer.running ? timer.pause : timer.start}
              leftIcon={timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            >
              {timer.running ? 'Pause' : timer.elapsedSeconds > 0 ? 'Resume' : 'Start Focus'}
            </Button>
            <Button
              variant="secondary"
              size="md"
              disabled={elapsedMins < 1}
              title={elapsedMins < 1 ? 'Run timer for at least 1 minute to log' : 'Save elapsed minutes'}
              onClick={async () => {
                await timer.completeIfElapsed();
                await Promise.all([loadData(), refreshUser()]);
              }}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
            >
              Log Elapsed ({elapsedMins}m)
            </Button>
            <Button
              variant="ghost"
              size="md"
              onClick={async () => {
                await timer.stopAndAbandon();
                await loadData();
              }}
              leftIcon={<Square className="w-3.5 h-3.5" />}
            >
              Stop
            </Button>
          </div>
          <p className="text-[11px] text-[#8C82A8] mt-3">
            Stopping or pausing does not count as completed focus time. Complete the countdown or log at least 1 elapsed minute.
          </p>
        </Card>

        <div className="lg:col-span-5 space-y-5">
          <Card padding="md" className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[11px] font-semibold text-[#7C7396]">Completed</p>
              <p className="text-xl font-extrabold text-[#1E1633]">{stats.completedCount}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#7C7396]">Total Focus</p>
              <p className="text-xl font-extrabold text-[#7139D8]">{stats.totalMinutes}m</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#7C7396]">Avg Length</p>
              <p className="text-xl font-extrabold text-[#24B47E]">{stats.avgDuration}m</p>
            </div>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Recommended Deep Block"
              action={<Sparkles className="w-4 h-4 text-[#7139D8]" />}
            />
            <p className="text-xs text-[#5C5377]">
              For coding labs or multi-page assignments, a 40-minute block paired with a 10-minute recovery break balances focus and retention.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => timer.selectMode('CUSTOM', 40)}
            >
              Load 40m Block
            </Button>
          </Card>

          <Card padding="md">
            <CardHeader title="Recent Session History" />
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {sessions.length === 0 ? (
                <p className="text-xs text-[#7C7396]">No focus sessions recorded yet.</p>
              ) : (
                sessions.slice(0, 10).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#1E1633] truncate">
                        {s.task ? `${s.task.code}: ${s.task.title}` : s.mode.replace('_', ' ')}
                      </p>
                      <p className="text-[11px] text-[#7C7396]">
                        {new Date(s.startedAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge tone={s.completed ? 'green' : 'neutral'}>
                      {s.completed ? `${s.actualMinutes}m` : 'Abandoned'}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
