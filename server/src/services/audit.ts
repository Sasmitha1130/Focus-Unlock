import { prisma } from '../lib/prisma.js';

export async function recordAudit(params: {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadataJson: JSON.stringify(params.metadata ?? {}),
    },
  });
}

/**
 * Creates an in-app notification with deduplication so repeated actions
 * within 12 hours do not flood the user with identical unread alerts.
 */
export async function createNotification(params: {
  userId: string;
  type: 'DEADLINE' | 'FOCUS' | 'EVIDENCE' | 'REVIEW' | 'REWARD' | 'UNLOCK' | 'GROUP';
  title: string;
  message: string;
  link?: string;
}): Promise<boolean> {
  const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const duplicate = await prisma.notification.findFirst({
    where: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      isRead: false,
      createdAt: { gte: twelveHoursAgo },
    },
  });

  if (duplicate) {
    return false;
  }

  await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link ?? '/',
    },
  });
  return true;
}

/**
 * Idempotently awards points for a unique (userId, sourceType, sourceId) pair.
 * Prevents duplicate submissions or repeated clicks from farming reward points.
 */
export async function awardUniquePoints(params: {
  userId: string;
  sourceType: 'TASK_VERIFIED' | 'CHALLENGE' | 'FOCUS_SESSION' | 'REDEEM';
  sourceId: string;
  pointsDelta: number;
  reason: string;
}): Promise<boolean> {
  const existing = await prisma.rewardTransaction.findUnique({
    where: {
      userId_sourceType_sourceId: {
        userId: params.userId,
        sourceType: params.sourceType,
        sourceId: params.sourceId,
      },
    },
  });

  if (existing) {
    return false;
  }

  await prisma.$transaction(async (tx) => {
    await tx.rewardTransaction.create({
      data: {
        userId: params.userId,
        sourceType: params.sourceType,
        sourceId: params.sourceId,
        pointsDelta: params.pointsDelta,
        reason: params.reason,
      },
    });

    const profile = await tx.profile.findUnique({
      where: { userId: params.userId },
    });

    if (profile) {
      const nextPoints = Math.max(0, profile.rewardPoints + params.pointsDelta);
      const nextLevel = Math.max(1, Math.floor(nextPoints / 300) + 1);
      await tx.profile.update({
        where: { userId: params.userId },
        data: {
          rewardPoints: nextPoints,
          level: nextLevel,
        },
      });
    }
  });

  return true;
}

/**
 * Updates streakDays & longestStreakDays based on consecutive days with
 * either a completed focus session or a verified task.
 */
export async function syncStreakForUser(userId: string): Promise<{ streakDays: number; longestStreakDays: number }> {
  const [profile, sessions, verifiedEvidences] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.focusSession.findMany({
      where: { userId, completed: true, mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] } },
      select: { startedAt: true },
    }),
    prisma.taskEvidence.findMany({
      where: { userId, status: 'VERIFIED' },
      select: { createdAt: true },
    }),
  ]);

  const activeDays = new Set<string>();
  for (const s of sessions) activeDays.add(s.startedAt.toISOString().slice(0, 10));
  for (const e of verifiedEvidences) activeDays.add(e.createdAt.toISOString().slice(0, 10));

  // Count consecutive days backward from today (or yesterday if nothing logged yet today)
  let streak = 0;
  const cursor = new Date();
  const todayKey = cursor.toISOString().slice(0, 10);
  if (!activeDays.has(todayKey)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (activeDays.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Keep existing seeded streak if higher (never abruptly wipe demo streaks on read)
  const effectiveStreak = Math.max(streak, profile?.streakDays ?? 0);
  const longestStreak = Math.max(effectiveStreak, profile?.longestStreakDays ?? 0);

  if (
    profile &&
    (profile.streakDays !== effectiveStreak ||
      profile.longestStreakDays !== longestStreak)
  ) {
    await prisma.profile.update({
      where: { userId },
      data: {
        streakDays: effectiveStreak,
        longestStreakDays: longestStreak,
      },
    });
  }

  return { streakDays: effectiveStreak, longestStreakDays: longestStreak };
}
