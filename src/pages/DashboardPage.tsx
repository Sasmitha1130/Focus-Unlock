import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  LockOpen,
  Play,
  Sparkles,
  Timer,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { CircularProgress } from '../components/ui/CircularProgress';
import { ProgressBar } from '../components/ui/ProgressBar';

interface DashboardPayload {
  profile: {
    name: string;
    semester: string;
    dailyTarget: number;
    streakDays: number;
    longestStreakDays: number;
    rewardPoints: number;
    level: number;
  };
  progress: {
    dailyTarget: number;
    weightedCompletion: number;
    rawCompletion: number;
    remainingProgress: number;
    isUnlocked: boolean;
    earnedEntertainmentMinutes: number;
    usedEntertainmentMinutes: number;
    remainingEntertainmentMinutes: number;
    restrictionStatus: 'RESTRICTED' | 'UNLOCKED';
    explanation: string;
    breakdown: Array<{
      taskId: string;
      title: string;
      weight: number;
      verificationCredit: number;
      contributionPercent: number;
      eligibleReason: string;
    }>;
  };
  kpis: {
    tasksCompleted: number;
    totalTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    focusMinutesToday: number;
    focusSessionsCount: number;
    streakDays: number;
    longestStreakDays: number;
    rewardPoints: number;
    level: number;
  };
  activeTasks: Array<{
    id: string;
    code: string;
    title: string;
    subjectName: string;
    priority: 'high' | 'medium' | 'low';
    progress: number;
    deadline: string;
    status: string;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    code: string;
    title: string;
    subjectName: string;
    deadline: string;
    priority: string;
  }>;
  todaySchedule: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    blockType: string;
    completed: boolean;
  }>;
  challenges: Array<{
    id: string;
    title: string;
    description: string;
    period: string;
    targetSteps: number;
    completedSteps: number;
    rewardPoints: number;
    claimed: boolean;
  }>;
  weeklyChart: Array<{
    day: string;
    focusHours: number;
    tasksDone: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
  aiInsights: string[];
}

export const DashboardPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const res = await apiFetch<DashboardPayload>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const onUpdate = () => void loadDashboard();
    window.addEventListener('fu:data-updated', onUpdate);
    return () => window.removeEventListener('fu:data-updated', onUpdate);
  }, [loadDashboard]);

  const handleTargetChange = async (target: number) => {
    setError('');
    setActionMsg('');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ dailyTarget: target }),
      });
      setActionMsg(`Daily unlock target updated to ${target}%.`);
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update daily target.');
    }
  };

  const handleUseBreak = async (mins: number) => {
    setError('');
    setActionMsg('');
    try {
      await apiFetch('/api/restrictions/use-entertainment', {
        method: 'POST',
        body: JSON.stringify({ minutes: mins }),
      });
      setActionMsg(`Logged ${mins}m of earned entertainment break time.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to use break time.');
    }
  };

  const handleClaimChallenge = async (challengeId: string) => {
    setError('');
    setActionMsg('');
    try {
      await apiFetch(`/api/rewards/challenges/${challengeId}/claim`, {
        method: 'POST',
      });
      setActionMsg('Challenge reward claimed!');
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim challenge reward.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl bg-white" />
        <div className="h-44 rounded-2xl bg-white" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <Card padding="lg" className="text-center space-y-3">
        <p className="text-sm font-bold text-[#D13A54]">{error}</p>
        <Button onClick={() => void loadDashboard()}>Retry</Button>
      </Card>
    );
  }

  if (!data) return null;

  const { profile, progress, kpis } = data;
  const focusHours = Math.floor(kpis.focusMinutesToday / 60);
  const focusMins = kpis.focusMinutesToday % 60;
  const todayDisplay = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#7139D8]">
            {todayDisplay} · {profile.semester}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1633] tracking-tight mt-0.5">
            Welcome back, {profile.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#6B6285] mt-0.5">
            Only verified task progress counts toward unlocking today’s entertainment allowance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/focus">
            <Button variant="outline" leftIcon={<Timer className="w-4 h-4 text-[#7139D8]" />}>
              Start Focus Timer
            </Button>
          </Link>
          <Link to="/evidence">
            <Button variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Upload Evidence
            </Button>
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">
          {actionMsg}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Entertainment Unlock Hero Card */}
      <Card
        padding="lg"
        className={`relative overflow-hidden transition-all ${
          progress.isUnlocked
            ? 'bg-gradient-to-br from-[#E8F8F1] via-white to-[#F3FCF8] border-[#BCEAD5]'
            : 'bg-gradient-to-br from-[#F4EEFF] via-white to-[#FAF8FF] border-[#E5DCFA]'
        }`}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={progress.isUnlocked ? 'green' : 'purple'} dot>
                {progress.restrictionStatus}
              </Badge>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7139D8]">
                <Sparkles className="w-3.5 h-3.5" />
                Weighted Entertainment Unlock Gate
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-[#38205F]">
              {progress.isUnlocked
                ? `Unlocked! ${progress.remainingEntertainmentMinutes}m remaining today`
                : `Complete ${progress.remainingProgress}% more verified work to unlock`}
            </h2>

            <p className="text-xs sm:text-sm text-[#5C5377] max-w-2xl">
              {progress.explanation}
            </p>

            <div className="max-w-xl">
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5 gap-2">
                <span>
                  Verified: <strong>{progress.weightedCompletion}%</strong> / Target{' '}
                  <strong className="text-[#7139D8]">{progress.dailyTarget}%</strong>{' '}
                  <span className="text-[#7C7396]">
                    (Raw: {progress.rawCompletion}%)
                  </span>
                </span>
                <span className="text-[#7139D8] shrink-0">
                  {progress.remainingProgress}% left
                </span>
              </div>
              <ProgressBar
                value={Math.min(
                  100,
                  Math.round((progress.weightedCompletion / progress.dailyTarget) * 100)
                )}
                color={progress.isUnlocked ? 'green' : 'purple'}
                height="lg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[#6B6285]">
                Daily Target:
              </span>
              {[60, 75, 80, 90].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => void handleTargetChange(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    progress.dailyTarget === t
                      ? 'bg-[#7139D8] text-white'
                      : 'bg-white border border-[#E5E1F2] text-[#5C5377]'
                  }`}
                >
                  {t}%
                </button>
              ))}
              {progress.isUnlocked && progress.remainingEntertainmentMinutes >= 10 && (
                <Button
                  size="sm"
                  variant="success"
                  leftIcon={<Play className="w-3.5 h-3.5" />}
                  onClick={() => void handleUseBreak(10)}
                >
                  Use 10m Break
                </Button>
              )}
              <button
                type="button"
                onClick={() => setShowBreakdown((s) => !s)}
                className="ml-1 text-xs font-semibold text-[#7139D8] hover:underline cursor-pointer"
              >
                {showBreakdown ? 'Hide weight breakdown' : 'How is this calculated?'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0 xl:w-72">
            <div className="bg-white rounded-2xl p-3.5 border border-[#ECEAF6]">
              <p className="text-[11px] font-semibold text-[#7C7396]">Daily Target</p>
              <p className="text-xl font-extrabold text-[#38205F]">
                {progress.dailyTarget}%
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3.5 border border-[#ECEAF6]">
              <p className="text-[11px] font-semibold text-[#7C7396]">Verified</p>
              <p className="text-xl font-extrabold text-[#7139D8]">
                {progress.weightedCompletion}%
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3.5 border border-[#ECEAF6]">
              <p className="text-[11px] font-semibold text-[#7C7396]">Earned / Used</p>
              <p className="text-lg font-extrabold text-[#1E1633]">
                {progress.earnedEntertainmentMinutes}m / {progress.usedEntertainmentMinutes}m
              </p>
            </div>
            <div
              className={`rounded-2xl p-3.5 border ${
                progress.isUnlocked
                  ? 'bg-[#E8F8F1] border-[#BBEAD6]'
                  : 'bg-white border-[#ECEAF6]'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-[#6B6285]">Remaining</p>
                {progress.isUnlocked ? (
                  <LockOpen className="w-3.5 h-3.5 text-[#24B47E]" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#7139D8]" />
                )}
              </div>
              <p className="text-xl font-extrabold text-[#1E1633]">
                {progress.remainingEntertainmentMinutes}m
              </p>
            </div>
          </div>
        </div>

        {showBreakdown && (
          <div className="mt-5 pt-4 border-t border-[#E6DFF8] space-y-2">
            <p className="text-xs font-bold text-[#38205F]">
              Weighted Progress Algorithm Breakdown (Priority × Difficulty × Effort × Verification Credit):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {progress.breakdown.map((b) => (
                <div
                  key={b.taskId}
                  className="p-2.5 rounded-xl bg-white border border-[#ECEAF6] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#1E1633] truncate">{b.title}</p>
                    <p className="text-[11px] text-[#7C7396] truncate">
                      {b.eligibleReason}
                    </p>
                  </div>
                  <Badge tone={b.verificationCredit > 0 ? 'green' : 'neutral'}>
                    +{b.contributionPercent}% (w={b.weight})
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <Card padding="md">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#E8F8F1] text-[#24B47E] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <Badge tone="green">Completed</Badge>
          </div>
          <p className="text-xs font-medium text-[#7C7396] mt-3">Tasks Completed</p>
          <p className="text-2xl font-extrabold text-[#1E1633]">
            {kpis.tasksCompleted}{' '}
            <span className="text-sm font-semibold text-[#8C82A8]">/ {kpis.totalTasks}</span>
          </p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#F1EBFF] text-[#7139D8] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <Badge tone={kpis.overdueTasks > 0 ? 'red' : 'green'}>
              {kpis.overdueTasks} Overdue
            </Badge>
          </div>
          <p className="text-xs font-medium text-[#7C7396] mt-3">Pending Tasks</p>
          <p className="text-2xl font-extrabold text-[#1E1633]">{kpis.pendingTasks}</p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#EAF3FF] text-[#2866C6] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <Badge tone="blue">{kpis.focusSessionsCount} Sessions</Badge>
          </div>
          <p className="text-xs font-medium text-[#7C7396] mt-3">Focus Time Today</p>
          <p className="text-2xl font-extrabold text-[#1E1633]">
            {focusHours}h {focusMins}m
          </p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#FEF6E6] text-[#F3B64A] flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <Badge tone="gold">
              <Flame className="w-3 h-3" /> {kpis.streakDays}d / best {kpis.longestStreakDays}d
            </Badge>
          </div>
          <p className="text-xs font-medium text-[#7C7396] mt-3">Reward Points</p>
          <p className="text-2xl font-extrabold text-[#1E1633]">
            {kpis.rewardPoints.toLocaleString()}{' '}
            <span className="text-xs font-semibold text-[#8C82A8]">Lv.{kpis.level}</span>
          </p>
        </Card>

        <Card padding="md" className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#7C7396]">Daily Score</p>
            <p className="text-lg font-extrabold text-[#38205F]">
              {progress.weightedCompletion}%
            </p>
            <p className="text-[11px] text-[#7D7499]">Target {progress.dailyTarget}%</p>
          </div>
          <CircularProgress
            value={progress.weightedCompletion}
            size={84}
            strokeWidth={8}
            sublabel="Verified"
            accent={progress.isUnlocked ? 'green' : 'purple'}
          />
        </Card>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          <Card padding="md">
            <CardHeader
              title="Active Tasks"
              subtitle="Prioritized coursework awaiting completion & verification"
              action={
                <Link to="/tasks" className="text-xs font-semibold text-[#7139D8] hover:underline">
                  Open My Tasks →
                </Link>
              }
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.activeTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-4 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge tone={task.priority === 'high' ? 'red' : task.priority === 'medium' ? 'gold' : 'green'}>
                        {task.priority}
                      </Badge>
                      <Badge tone="blue">{task.subjectName}</Badge>
                    </div>
                    <span className="text-[11px] font-bold text-[#8C82A8]">{task.code}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#1E1633]">{task.title}</h3>
                  <ProgressBar value={task.progress} height="sm" showLabel />
                  <div className="flex items-center justify-between text-[11px] text-[#7C7396]">
                    <span>Due {new Date(task.deadline).toLocaleDateString()}</span>
                    <Link to={`/evidence?taskId=${task.id}`} className="font-semibold text-[#7139D8] hover:underline">
                      Verify Work
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Weekly Productivity (Real DB Records)"
              subtitle="Focused study hours logged over the last 7 days"
              action={
                <Link to="/analytics" className="text-xs font-semibold text-[#7139D8] hover:underline">
                  Full Analytics →
                </Link>
              }
            />
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weeklyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF9" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#7C7396' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#7C7396' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #ECEAF6', fontSize: 12 }} />
                  <Bar dataKey="focusHours" name="Focus Hours" fill="#7139D8" radius={[8, 8, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Productivity Insights"
              subtitle="Generated from your live tasks, deadlines, and unlock score"
              action={<Sparkles className="w-4.5 h-4.5 text-[#7139D8]" />}
            />
            <div className="space-y-2.5">
              {data.aiInsights.map((insight, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs text-[#38205F]">
                  {insight}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="xl:col-span-4 space-y-6">
          <Card padding="md">
            <CardHeader
              title="Today’s Schedule"
              subtitle="Planned study & recharge blocks"
              action={
                <Link to="/planner" className="text-xs font-semibold text-[#7139D8] hover:underline">
                  Planner
                </Link>
              }
            />
            <div className="space-y-2.5">
              {data.todaySchedule.length === 0 ? (
                <p className="text-xs text-[#7C7396]">
                  No blocks scheduled yet. Generate one in Smart Planner.
                </p>
              ) : (
                data.todaySchedule.map((block) => (
                  <div
                    key={block.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1E1633] truncate">{block.title}</p>
                      <p className="text-[11px] text-[#7C7396]">
                        {block.startTime} – {block.endTime}
                      </p>
                    </div>
                    <Badge tone={block.completed ? 'green' : 'purple'}>
                      {block.completed ? 'Done' : block.blockType}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card padding="md">
            <CardHeader title="Upcoming Deadlines" action={<Calendar className="w-4 h-4 text-[#7139D8]" />} />
            <div className="space-y-2.5">
              {data.upcomingDeadlines.map((dl) => (
                <div
                  key={dl.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E1633] truncate">{dl.title}</p>
                    <p className="text-[11px] text-[#7C7396]">
                      {dl.code} · {dl.subjectName}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#38205F] shrink-0">
                    {new Date(dl.deadline).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card padding="md">
            <CardHeader title="Daily & Weekly Challenges" action={<Trophy className="w-4.5 h-4.5 text-[#F3B64A]" />} />
            <div className="space-y-3">
              {data.challenges.map((ch) => {
                const ready = ch.completedSteps >= ch.targetSteps;
                return (
                  <div
                    key={ch.id}
                    className="p-3.5 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#1E1633]">{ch.title}</p>
                        <p className="text-[11px] text-[#7C7396]">{ch.description}</p>
                      </div>
                      <Badge tone="gold">+{ch.rewardPoints} pts</Badge>
                    </div>
                    <ProgressBar
                      value={Math.min(100, Math.round((ch.completedSteps / ch.targetSteps) * 100))}
                      color={ch.claimed ? 'green' : 'purple'}
                      height="sm"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[#6B6285]">
                        {ch.completedSteps}/{ch.targetSteps}
                      </span>
                      {ch.claimed ? (
                        <Badge tone="green">Claimed</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant={ready ? 'primary' : 'outline'}
                          disabled={!ready}
                          onClick={() => void handleClaimChallenge(ch.id)}
                        >
                          Claim Reward
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card padding="md">
            <CardHeader title="Recent Activity" />
            <div className="space-y-2 text-xs">
              {data.recentActivity.length === 0 ? (
                <p className="text-[#7C7396]">No recent activity logged yet.</p>
              ) : (
                data.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between py-1.5 border-b border-[#F2F0F9] last:border-none"
                  >
                    <span className="font-medium text-[#38205F]">
                      {act.action.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-[#8C82A8]">
                      {new Date(act.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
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
