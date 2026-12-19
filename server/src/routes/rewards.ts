import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { awardUniquePoints, createNotification } from '../services/audit.js';

export const rewardsRouter = Router();
rewardsRouter.use(requireAuth);

const CATALOG = [
  {
    id: 'pass-30m',
    title: '30-Min Bonus Streaming / Gaming Pass',
    cost: 300,
    category: 'Entertainment',
  },
  {
    id: 'streak-shield',
    title: '1-Day Streak Freeze Shield',
    cost: 450,
    category: 'Streak Perk',
  },
  {
    id: 'focus-badge',
    title: 'Campus Scholar Profile Frame',
    cost: 600,
    category: 'Cosmetic',
  },
];

rewardsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const [profile, challenges, achievements, userAchievements, transactions, unlockHistory, allProfiles] =
    await Promise.all([
      prisma.profile.findUnique({ where: { userId } }),
      prisma.challenge.findMany({ where: { userId }, orderBy: { period: 'asc' } }),
      prisma.achievement.findMany(),
      prisma.userAchievement.findMany({ where: { userId } }),
      prisma.rewardTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
      prisma.entertainmentUnlockHistory.findMany({
        where: { userId },
        orderBy: { unlockedAt: 'desc' },
        take: 10,
      }),
      prisma.profile.findMany({
        orderBy: { rewardPoints: 'desc' },
        take: 8,
        select: { userId: true, name: true, course: true, rewardPoints: true, streakDays: true, level: true },
      }),
    ]);

  const achMap = new Map(userAchievements.map((ua) => [ua.achievementId, ua]));
  const mergedAchievements = achievements.map((a) => {
    const ua = achMap.get(a.id);
    return {
      ...a,
      progress: ua?.progress ?? 0,
      unlockedAt: ua?.unlockedAt ?? null,
    };
  });

  res.json({
    profile,
    challenges,
    achievements: mergedAchievements,
    transactions,
    unlockHistory,
    leaderboard: allProfiles,
    catalog: CATALOG,
  });
});

rewardsRouter.post('/challenges/:id/claim', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const challengeId = String(req.params.id);
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, userId },
  });

  if (!challenge) {
    res.status(404).json({ error: 'Challenge not found' });
    return;
  }
  if (challenge.claimed) {
    res.status(400).json({ error: 'Challenge reward already claimed' });
    return;
  }
  if (challenge.completedSteps < challenge.targetSteps) {
    res.status(400).json({ error: 'Challenge requirements not yet met' });
    return;
  }

  await prisma.challenge.update({
    where: { id: challenge.id },
    data: { claimed: true },
  });

  await awardUniquePoints({
    userId,
    sourceType: 'CHALLENGE',
    sourceId: challenge.id,
    pointsDelta: challenge.rewardPoints,
    reason: `Claimed challenge: ${challenge.title}`,
  });

  await createNotification({
    userId,
    type: 'REWARD',
    title: 'Challenge Reward Claimed',
    message: `Earned +${challenge.rewardPoints} XP for "${challenge.title}".`,
    link: '/rewards',
  });

  const profile = await prisma.profile.findUnique({ where: { userId } });
  res.json({ ok: true, profile });
});

rewardsRouter.post('/redeem', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({ rewardId: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'rewardId required' });
    return;
  }

  const item = CATALOG.find((c) => c.id === parsed.data.rewardId);
  if (!item) {
    res.status(404).json({ error: 'Reward item not found' });
    return;
  }

  const redemptionKey = `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const updated = await prisma.$transaction(async (tx) => {
    const deducted = await tx.profile.updateMany({
      where: { userId, rewardPoints: { gte: item.cost } },
      data: { rewardPoints: { decrement: item.cost } },
    });
    if (deducted.count === 0) {
      return null;
    }
    await tx.rewardTransaction.create({
      data: {
        userId,
        sourceType: 'REDEEM',
        sourceId: redemptionKey,
        pointsDelta: -item.cost,
        reason: `Redeemed: ${item.title}`,
      },
    });
    const fresh = await tx.profile.findUnique({ where: { userId } });
    if (fresh) {
      const nextLevel = Math.max(1, Math.floor(fresh.rewardPoints / 300) + 1);
      if (fresh.level !== nextLevel) {
        return tx.profile.update({
          where: { userId },
          data: { level: nextLevel },
        });
      }
    }
    return fresh;
  });

  if (!updated) {
    res.status(400).json({ error: 'Insufficient reward points' });
    return;
  }

  res.json({ ok: true, redeemed: item, profile: updated });
});
