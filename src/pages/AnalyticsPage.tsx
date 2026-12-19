import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Sparkles } from 'lucide-react';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';

interface AnalyticsPayload {
  range: string;
  summary: {
    tasksCompleted: number;
    totalTasks: number;
    completionRate: number;
    tasksMissed: number;
    onTimeRate: number;
    focusHours: number;
    avgSessionMins: number;
    streakDays: number;
    longestStreakDays: number;
    rewardPoints: number;
    weightedCompletion: number;
    plannedVsActual: { plannedHours: number; actualHours: number };
  };
  trendSeries: Array<{ label: string; focusHours: number; tasksCompleted: number; plannedHours: number }>;
  subjectProductivity: Array<{ subject: string; hours: number; completionRate: number }>;
  categoryPerformance: Array<{ category: string; completed: number; total: number; completionRate: number }>;
  distractionPatterns: Array<{ target: string; attempts: number }>;
  recommendations: string[];
}

export const AnalyticsPage: React.FC = () => {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      setErr('');
      const res = await apiFetch<AnalyticsPayload>(`/api/analytics?range=${range}`);
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load analytics.');
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!data) {
    return err ? (
      <Card padding="lg" className="text-center space-y-3">
        <p className="text-sm font-bold text-[#D13A54]">{err}</p>
        <Button onClick={() => void load()}>Retry</Button>
      </Card>
    ) : (
      <div className="h-64 rounded-2xl bg-white animate-pulse" />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Analytics &amp; Reports
          </h1>
          <p className="text-sm text-[#6B6285]">
            Calculated strictly from your real saved tasks, focus sessions, schedules, and bypass logs.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#ECEAF6]">
          {(['daily', 'weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                range === r ? 'bg-[#7139D8] text-white' : 'text-[#5C5377]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="md">
          <p className="text-xs text-[#7C7396]">On-Time / Completion</p>
          <p className="text-2xl font-extrabold text-[#24B47E] mt-1">
            {data.summary.onTimeRate}% / {data.summary.completionRate}%
          </p>
          <p className="text-[11px] text-[#7C7396] mt-0.5">
            {data.summary.tasksCompleted}/{data.summary.totalTasks} done · {data.summary.tasksMissed} overdue
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#7C7396]">Focus Hours Logged</p>
          <p className="text-2xl font-extrabold text-[#7139D8] mt-1">
            {data.summary.focusHours}h
          </p>
          <p className="text-[11px] text-[#7C7396] mt-0.5">
            Avg {data.summary.avgSessionMins}m / session
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#7C7396]">Planned vs Actual</p>
          <p className="text-2xl font-extrabold text-[#1E1633] mt-1">
            {data.summary.plannedVsActual.actualHours}h / {data.summary.plannedVsActual.plannedHours}h
          </p>
          <p className="text-[11px] text-[#7C7396] mt-0.5">Study schedule adherence</p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#7C7396]">Verified / Streak</p>
          <p className="text-2xl font-extrabold text-[#38205F] mt-1">
            {data.summary.weightedCompletion}% · {data.summary.streakDays}d
          </p>
          <p className="text-[11px] text-[#7C7396] mt-0.5">
            Best streak: {data.summary.longestStreakDays}d · {data.summary.rewardPoints} XP
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="md">
          <CardHeader
            title="Productivity Trend"
            subtitle="Real focus hours logged in selected window"
            action={<BarChart3 className="w-4.5 h-4.5 text-[#7139D8]" />}
          />
          {data.trendSeries.every((p) => p.focusHours === 0) ? (
            <p className="text-xs text-[#7C7396] py-16 text-center">
              No completed focus sessions recorded for this period yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#7C7396' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#7C7396' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="focusHours"
                    name="Focus Hours"
                    stroke="#7139D8"
                    fill="#7139D8"
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card padding="md">
          <CardHeader
            title="Subject-Wise Completion"
            subtitle="Verified completion rate (%) across subjects"
          />
          {data.subjectProductivity.length === 0 ? (
            <p className="text-xs text-[#7C7396] py-16 text-center">
              Add academic tasks to see subject-level breakdowns.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjectProductivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF9" vertical={false} />
                  <XAxis
                    dataKey="subject"
                    interval={0}
                    tick={{ fontSize: 10, fill: '#7C7396' }}
                    tickFormatter={(val: string) =>
                      val.length > 12 ? `${val.slice(0, 11)}…` : val
                    }
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#7C7396' }} />
                  <Tooltip />
                  <Bar dataKey="completionRate" name="Completion %" fill="#24B47E" radius={[8, 8, 0, 0]} barSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Category Performance */}
      <Card padding="md" className="space-y-3">
        <CardHeader title="Category-Wise Performance" subtitle="Completion progress by academic task type" />
        {data.categoryPerformance.length === 0 ? (
          <p className="text-xs text-[#7C7396]">No tasks recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.categoryPerformance.map((cat) => (
              <div key={cat.category} className="p-3.5 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2 text-xs">
                <div className="flex items-center justify-between font-bold">
                  <span className="capitalize text-[#1E1633]">{cat.category}</span>
                  <span className="text-[#7139D8]">{cat.completed}/{cat.total}</span>
                </div>
                <ProgressBar value={cat.completionRate} color="purple" height="sm" />
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Distraction Patterns & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="md" className="space-y-3">
          <CardHeader title="Distraction & Bypass Patterns" />
          {data.distractionPatterns.length === 0 ? (
            <p className="text-xs text-[#7C7396]">No bypass attempts recorded.</p>
          ) : (
            data.distractionPatterns.map((d) => (
              <div
                key={d.target}
                className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs"
              >
                <span className="font-bold text-[#1E1633]">{d.target}</span>
                <Badge tone="red">{d.attempts} attempt(s)</Badge>
              </div>
            ))
          )}
        </Card>

        <Card padding="md" className="space-y-3">
          <CardHeader title="Actionable Recommendations" action={<Sparkles className="w-4.5 h-4.5 text-[#7139D8]" />} />
          {data.recommendations.map((rec, i) => (
            <div key={i} className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs text-[#38205F]">
              {rec}
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};
