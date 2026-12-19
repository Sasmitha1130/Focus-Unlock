import { prisma } from '../lib/prisma.js';
import {
  calculateWeightedProductivity,
  type WeightedProgressResult,
} from './progressEngine.js';
import { createNotification } from './audit.js';

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recomputeUserProgress(
  userId: string
): Promise<WeightedProgressResult> {
  const dateKey = getTodayDateKey();
  const startOfDay = new Date(`${dateKey}T00:00:00.000Z`);

  const [profile, tasks, sessions, prev] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.task.findMany({
      where: { userId },
      include: {
        evidences: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { verificationResult: true },
        },
      },
    }),
    prisma.focusSession.findMany({
      where: {
        userId,
        startedAt: { gte: startOfDay },
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
    }),
    prisma.productivityProgress.findUnique({
      where: { userId_dateKey: { userId, dateKey } },
    }),
  ]);

  const dailyTarget = profile?.dailyTarget ?? 75;
  const dailyAllowance = profile?.dailyEntertainmentAllowance ?? 60;
  const focusMinutesToday = sessions.reduce((s, item) => s + item.actualMinutes, 0);
  const usedEntertainmentMinutes = prev?.usedEntertainmentMinutes ?? 0;

  const taskInputs = tasks.map((t) => {
    const latestEv = t.evidences[0];
    const latestStatus =
      latestEv?.status === 'MANUAL_REVIEW_REQUIRED'
        ? 'MANUAL_REVIEW_REQUIRED'
        : latestEv?.verificationResult?.status ?? latestEv?.status ?? null;
    return {
      id: t.id,
      title: t.title,
      status: t.status,
      progress: t.progress,
      priority: t.priority,
      difficulty: t.difficulty,
      estimatedMinutes: t.estimatedMinutes,
      latestEvidenceStatus: latestStatus,
    };
  });

  const result = calculateWeightedProductivity({
    tasks: taskInputs,
    dailyTarget,
    dailyAllowanceMinutes: dailyAllowance,
    focusMinutesToday,
    usedEntertainmentMinutes,
  });

  const tasksCompleted = tasks.filter((t) => t.status === 'completed').length;

  await prisma.productivityProgress.upsert({
    where: { userId_dateKey: { userId, dateKey } },
    create: {
      userId,
      dateKey,
      dailyTarget: result.dailyTarget,
      weightedCompletion: result.weightedCompletion,
      earnedEntertainmentMinutes: result.earnedEntertainmentMinutes,
      usedEntertainmentMinutes,
      unlocked: result.isUnlocked,
      focusMinutes: focusMinutesToday,
      tasksCompleted,
    },
    update: {
      dailyTarget: result.dailyTarget,
      weightedCompletion: result.weightedCompletion,
      earnedEntertainmentMinutes: result.earnedEntertainmentMinutes,
      unlocked: result.isUnlocked,
      focusMinutes: focusMinutesToday,
      tasksCompleted,
    },
  });

  if (result.isUnlocked && !prev?.unlocked) {
    await prisma.entertainmentUnlockHistory.create({
      data: {
        userId,
        dateKey,
        earnedMinutes: result.earnedEntertainmentMinutes,
        weightedCompletion: result.weightedCompletion,
        dailyTarget: result.dailyTarget,
      },
    });
    await createNotification({
      userId,
      type: 'UNLOCK',
      title: 'Entertainment Time Unlocked!',
      message: `You crossed ${result.dailyTarget}% verified completion and unlocked ${result.earnedEntertainmentMinutes} minutes of break time.`,
      link: '/',
    });
  }

  return result;
}
