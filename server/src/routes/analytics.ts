import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { recomputeUserProgress } from '../services/progressHelper.js';
import { syncStreakForUser } from '../services/audit.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const range = (req.query.range as string) || 'weekly';

  const [tasks, sessions, schedules, bypasses, profile, progress, streakInfo] = await Promise.all([
    prisma.task.findMany({ where: { userId } }),
    prisma.focusSession.findMany({
      where: {
        userId,
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
      orderBy: { startedAt: 'asc' },
    }),
    prisma.studySchedule.findMany({ where: { userId } }),
    prisma.bypassAttempt.findMany({ where: { userId } }),
    prisma.profile.findUnique({ where: { userId } }),
    recomputeUserProgress(userId),
    syncStreakForUser(userId),
  ]);

  const now = new Date();
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const missedTasks = tasks.filter((t) => t.status !== 'completed' && t.deadline < now);
  const completionRate =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;
  const onTimeRate =
    tasks.length > 0
      ? Math.round(((tasks.length - missedTasks.length) / tasks.length) * 100)
      : 100;

  const totalFocusMins = sessions.reduce((s, x) => s + x.actualMinutes, 0);
  const avgSessionMins =
    sessions.length > 0 ? Math.round(totalFocusMins / sessions.length) : 0;

  // Subject breakdown from actual tasks
  const subjectMap = new Map<string, { subject: string; plannedMins: number; completedTasks: number; totalTasks: number }>();
  for (const t of tasks) {
    const cur = subjectMap.get(t.subjectName) ?? {
      subject: t.subjectName,
      plannedMins: 0,
      completedTasks: 0,
      totalTasks: 0,
    };
    cur.plannedMins += t.estimatedMinutes;
    cur.totalTasks += 1;
    if (t.status === 'completed') cur.completedTasks += 1;
    subjectMap.set(t.subjectName, cur);
  }

  const subjectProductivity = Array.from(subjectMap.values()).map((s) => ({
    subject: s.subject,
    hours: Number((s.plannedMins / 60).toFixed(1)),
    completionRate: s.totalTasks > 0 ? Math.round((s.completedTasks / s.totalTasks) * 100) : 0,
  }));

  // Category breakdown from actual tasks
  const catMap = new Map<string, { category: string; completed: number; total: number }>();
  for (const t of tasks) {
    const cur = catMap.get(t.category) ?? { category: t.category, completed: 0, total: 0 };
    cur.total += 1;
    if (t.status === 'completed') cur.completed += 1;
    catMap.set(t.category, cur);
  }
  const categoryPerformance = Array.from(catMap.values()).map((c) => ({
    category: c.category.replace(/_/g, ' '),
    completed: c.completed,
    total: c.total,
    completionRate: c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0,
  }));

  // Planned vs actual
  const plannedStudyMins = schedules
    .filter((b) => b.blockType === 'study')
    .reduce((s, b) => s + b.plannedMinutes, 0);
  const actualStudyMins = totalFocusMins;

  // Strictly real DB-derived trend series (zero hardcoded fake values)
  let trendSeries: Array<{ label: string; focusHours: number; tasksCompleted: number; plannedHours: number }> = [];
  if (range === 'monthly') {
    for (let w = 3; w >= 0; w--) {
      const end = new Date();
      end.setUTCDate(end.getUTCDate() - w * 7);
      end.setUTCHours(23, 59, 59, 999);
      const start = new Date(end);
      start.setUTCDate(start.getUTCDate() - 6);
      start.setUTCHours(0, 0, 0, 0);
      const sMs = start.getTime();
      const eMs = end.getTime();
      const mins = sessions
        .filter((x) => {
          const ts = x.startedAt.getTime();
          return ts >= sMs && ts <= eMs;
        })
        .reduce((acc, x) => acc + x.actualMinutes, 0);
      const done = completedTasks.filter((t) => {
        const ts = t.updatedAt.getTime();
        return ts >= sMs && ts <= eMs;
      }).length;
      const pMins = schedules
        .filter((b) => {
          if (b.blockType !== 'study') return false;
          const ts = new Date(`${b.dateKey}T12:00:00.000Z`).getTime();
          return ts >= sMs && ts <= eMs;
        })
        .reduce((acc, b) => acc + b.plannedMinutes, 0);
      trendSeries.push({
        label: `Week ${4 - w}`,
        focusHours: Number((mins / 60).toFixed(2)),
        tasksCompleted: done,
        plannedHours: Number((pMins / 60).toFixed(2)),
      });
    }
  } else {
    const daysCount = range === 'daily' ? 1 : 7;
    for (let offset = daysCount - 1; offset >= 0; offset--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - offset);
      const dk = d.toISOString().slice(0, 10);
      const label =
        daysCount === 1
          ? `Today (${dk})`
          : d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const mins = sessions
        .filter((x) => x.startedAt.toISOString().slice(0, 10) === dk)
        .reduce((acc, x) => acc + x.actualMinutes, 0);
      const done = completedTasks.filter(
        (t) => t.updatedAt.toISOString().slice(0, 10) === dk
      ).length;
      const pMins = schedules
        .filter((b) => b.blockType === 'study' && b.dateKey === dk)
        .reduce((acc, b) => acc + b.plannedMinutes, 0);
      trendSeries.push({
        label,
        focusHours: Number((mins / 60).toFixed(2)),
        tasksCompleted: done,
        plannedHours: Number((pMins / 60).toFixed(2)),
      });
    }
  }

  const distractionMap = new Map<string, number>();
  for (const b of bypasses) {
    distractionMap.set(b.target, (distractionMap.get(b.target) ?? 0) + 1);
  }
  const distractionPatterns = Array.from(distractionMap.entries()).map(([target, attempts]) => ({
    target,
    attempts,
  }));

  res.json({
    range,
    summary: {
      tasksCompleted: completedTasks.length,
      totalTasks: tasks.length,
      completionRate,
      tasksMissed: missedTasks.length,
      onTimeRate,
      focusHours: Number((totalFocusMins / 60).toFixed(2)),
      avgSessionMins,
      streakDays: streakInfo.streakDays,
      longestStreakDays: streakInfo.longestStreakDays,
      rewardPoints: profile?.rewardPoints ?? 0,
      weightedCompletion: progress.weightedCompletion,
      plannedVsActual: {
        plannedHours: Number((plannedStudyMins / 60).toFixed(2)),
        actualHours: Number((actualStudyMins / 60).toFixed(2)),
      },
    },
    trendSeries,
    subjectProductivity,
    categoryPerformance,
    distractionPatterns,
    recommendations: [
      missedTasks.length > 0
        ? `Clear ${missedTasks.length} overdue item(s) early in your morning block to raise on-time completion above 90%.`
        : 'Strong deadline discipline — zero overdue tasks right now.',
      avgSessionMins === 0
        ? 'Complete your first focus timer session to start building focus trend insights.'
        : avgSessionMins < 25
          ? `Your average session is ${avgSessionMins}m. Try extending to 25–40 minute blocks for deeper retention.`
          : `Your average session of ${avgSessionMins}m aligns well with deep-work habits.`,
      tasks.length === 0
        ? 'Create academic tasks in My Tasks to populate subject and category analytics.'
        : `${completionRate}% of your tasks have verified completion.`,
    ],
  });
});
