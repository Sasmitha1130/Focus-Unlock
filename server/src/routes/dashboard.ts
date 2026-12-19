import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getTodayDateKey, recomputeUserProgress } from '../services/progressHelper.js';
import { isLiveAiConfigured } from '../services/aiService.js';
import { syncStreakForUser } from '../services/audit.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const dateKey = getTodayDateKey();
  const startOfDay = new Date(`${dateKey}T00:00:00.000Z`);
  const sevenDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);

  const [
    profile,
    tasks,
    challenges,
    todaySchedule,
    todaySessions,
    weekSessions,
    allSessionsCount,
    restriction,
    recentAudits,
    unreadNotifications,
    progress,
    streakInfo,
  ] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.task.findMany({
      where: { userId },
      include: {
        subtasks: true,
        evidences: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { verificationResult: true },
        },
      },
      orderBy: { deadline: 'asc' },
    }),
    prisma.challenge.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.studySchedule.findMany({
      where: { userId, dateKey },
      orderBy: { startTime: 'asc' },
    }),
    prisma.focusSession.findMany({
      where: {
        userId,
        startedAt: { gte: startOfDay },
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
    }),
    prisma.focusSession.findMany({
      where: {
        userId,
        startedAt: { gte: sevenDaysAgo },
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
    }),
    prisma.focusSession.count({
      where: {
        userId,
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
    }),
    prisma.restrictionSetting.findUnique({ where: { userId } }),
    prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    recomputeUserProgress(userId),
    syncStreakForUser(userId),
  ]);

  const now = new Date();
  const tasksCompleted = tasks.filter((t) => t.status === 'completed').length;
  const pendingTasks = tasks.filter((t) => t.status !== 'completed').length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'completed' && t.deadline < now
  ).length;
  const focusMinutesToday = todaySessions.reduce((s, x) => s + x.actualMinutes, 0);

  // Build genuine last-7-days chart strictly from saved DB records (no fake baseline numbers).
  const weeklyChart: Array<{ day: string; dateKey: string; focusHours: number; tasksDone: number; goalMet: boolean }> = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - offset);
    const dk = d.toISOString().slice(0, 10);
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const mins = weekSessions
      .filter((s) => s.startedAt.toISOString().slice(0, 10) === dk)
      .reduce((acc, s) => acc + s.actualMinutes, 0);
    const doneCount = tasks.filter(
      (t) => t.status === 'completed' && t.updatedAt.toISOString().slice(0, 10) === dk
    ).length;
    const focusHours = Number((mins / 60).toFixed(2));
    weeklyChart.push({
      day: dayLabel,
      dateKey: dk,
      focusHours,
      tasksDone: doneCount,
      goalMet: focusHours >= 1.5,
    });
  }

  const aiInsights = [
    overdueTasks > 0
      ? `Prioritize ${overdueTasks} overdue task(s) first — verifying overdue work raises your weighted unlock score fastest.`
      : 'Zero overdue tasks! Keep your streak strong with a focused study session.',
    progress.isUnlocked
      ? `Entertainment gate is UNLOCKED (${progress.weightedCompletion}% >= ${progress.dailyTarget}%). ${progress.remainingEntertainmentMinutes}m of break time remaining today.`
      : `You need ${progress.remainingProgress}% more verified task progress to unlock entertainment access.`,
    `Insights mode: ${isLiveAiConfigured() ? 'Live AI Provider' : 'Rule-Based Demo Mode (no paid API key required)'}`,
  ];

  res.json({
    profile,
    progress,
    kpis: {
      tasksCompleted,
      totalTasks: tasks.length,
      pendingTasks,
      overdueTasks,
      focusMinutesToday,
      focusSessionsCount: allSessionsCount,
      streakDays: streakInfo.streakDays,
      longestStreakDays: streakInfo.longestStreakDays,
      rewardPoints: profile?.rewardPoints ?? 0,
      level: profile?.level ?? 1,
      unreadNotifications,
    },
    activeTasks: tasks.filter((t) => t.status !== 'completed').slice(0, 4),
    upcomingDeadlines: tasks.filter((t) => t.status !== 'completed').slice(0, 5),
    todaySchedule,
    challenges,
    weeklyChart,
    recentActivity: recentAudits,
    aiInsights,
    restriction,
  });
});
