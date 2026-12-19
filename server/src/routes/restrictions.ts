import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getTodayDateKey, recomputeUserProgress } from '../services/progressHelper.js';
import { createNotification, recordAudit } from '../services/audit.js';

export const restrictionsRouter = Router();
restrictionsRouter.use(requireAuth);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

restrictionsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [setting, attempts, emergencyUsedThisWeek, unlockHistory, progress] = await Promise.all([
    prisma.restrictionSetting.findUnique({ where: { userId } }),
    prisma.bypassAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.bypassAttempt.count({
      where: { userId, wasEmergencyAccess: true, createdAt: { gte: weekAgo } },
    }),
    prisma.entertainmentUnlockHistory.findMany({
      where: { userId },
      orderBy: { unlockedAt: 'desc' },
      take: 15,
    }),
    recomputeUserProgress(userId),
  ]);

  res.json({
    setting,
    attempts,
    unlockHistory,
    progress,
    emergencyUsedThisWeek,
    architectureNote:
      'Web portal exposes restriction policy and real-time unlock state. Actual OS-level desktop/mobile app blocking requires the separate Browser Extension or Android Companion App.',
  });
});

restrictionsRouter.put('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    blockedDomains: z.array(z.string()).optional(),
    blockedCategories: z.array(z.string()).optional(),
    scheduleStart: z.string().regex(TIME_RE).optional(),
    scheduleEnd: z.string().regex(TIME_RE).optional(),
    strictMode: z.boolean().optional(),
    emergencyPassesPerWeek: z.number().int().min(0).max(5).optional(),
    emergencyDurationMins: z.number().int().min(5).max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid restriction policy payload' });
    return;
  }

  const d = parsed.data;
  const setting = await prisma.restrictionSetting.upsert({
    where: { userId },
    create: {
      userId,
      blockedDomainsJson: JSON.stringify(d.blockedDomains ?? ['youtube.com', 'instagram.com']),
      blockedCategoriesJson: JSON.stringify(d.blockedCategories ?? ['Social Media']),
      scheduleStart: d.scheduleStart ?? '08:00',
      scheduleEnd: d.scheduleEnd ?? '21:00',
      strictMode: d.strictMode ?? true,
      emergencyPassesPerWeek: d.emergencyPassesPerWeek ?? 2,
      emergencyDurationMins: d.emergencyDurationMins ?? 10,
    },
    update: {
      ...(d.blockedDomains ? { blockedDomainsJson: JSON.stringify(d.blockedDomains) } : {}),
      ...(d.blockedCategories
        ? { blockedCategoriesJson: JSON.stringify(d.blockedCategories) }
        : {}),
      ...(d.scheduleStart ? { scheduleStart: d.scheduleStart } : {}),
      ...(d.scheduleEnd ? { scheduleEnd: d.scheduleEnd } : {}),
      ...(d.strictMode !== undefined ? { strictMode: d.strictMode } : {}),
      ...(d.emergencyPassesPerWeek !== undefined
        ? { emergencyPassesPerWeek: d.emergencyPassesPerWeek }
        : {}),
      ...(d.emergencyDurationMins !== undefined
        ? { emergencyDurationMins: d.emergencyDurationMins }
        : {}),
    },
  });

  await recordAudit({
    userId,
    action: 'RESTRICTION_POLICY_UPDATED',
    entityType: 'RestrictionSetting',
    entityId: setting.id,
  });

  res.json({ setting });
});

restrictionsRouter.post('/use-entertainment', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    minutes: z.number().int().min(1).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Minutes must be between 1 and 120' });
    return;
  }

  const current = await recomputeUserProgress(userId);
  if (!current.isUnlocked) {
    res.status(403).json({
      error: `Entertainment is currently locked (${current.remainingProgress}% short of your ${current.dailyTarget}% verified target).`,
    });
    return;
  }

  if (parsed.data.minutes > current.remainingEntertainmentMinutes) {
    res.status(400).json({
      error: `Only ${current.remainingEntertainmentMinutes} earned break minutes remaining today.`,
    });
    return;
  }

  const dateKey = getTodayDateKey();
  await prisma.productivityProgress.update({
    where: { userId_dateKey: { userId, dateKey } },
    data: {
      usedEntertainmentMinutes: { increment: parsed.data.minutes },
    },
  });

  await recordAudit({
    userId,
    action: 'ENTERTAINMENT_TIME_USED',
    entityType: 'ProductivityProgress',
    entityId: dateKey,
    metadata: { minutesUsed: parsed.data.minutes },
  });

  const updated = await recomputeUserProgress(userId);
  res.json({ progress: updated });
});

restrictionsRouter.post('/emergency-access', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    target: z.string().min(2),
    reason: z.string().min(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Target and reason (4+ chars) required' });
    return;
  }

  const setting = await prisma.restrictionSetting.findUnique({ where: { userId } });
  const maxPasses = setting?.emergencyPassesPerWeek ?? 2;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const used = await prisma.bypassAttempt.count({
    where: { userId, wasEmergencyAccess: true, createdAt: { gte: weekAgo } },
  });

  if (used >= maxPasses) {
    res.status(429).json({
      error: `Weekly emergency access limit (${maxPasses}) reached. Complete verified tasks to unlock normally.`,
    });
    return;
  }

  const attempt = await prisma.bypassAttempt.create({
    data: {
      userId,
      target: parsed.data.target.trim(),
      reason: parsed.data.reason.trim(),
      source: 'WEB_SIMULATION',
      wasEmergencyAccess: true,
    },
  });

  await createNotification({
    userId,
    type: 'UNLOCK',
    title: 'Emergency Access Used',
    message: `Limited emergency pass logged for ${parsed.data.target}. (${maxPasses - used - 1} remaining this week).`,
    link: '/settings',
  });

  res.status(201).json({
    attempt,
    grantedMinutes: setting?.emergencyDurationMins ?? 10,
    remainingPasses: maxPasses - used - 1,
    warning:
      'Repeated emergency access reduces accountability. Complete verified coursework to unlock normally.',
  });
});

restrictionsRouter.post('/bypass-attempt', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    target: z.string().min(2),
    source: z.enum(['WEB_SIMULATION', 'EXTENSION', 'ANDROID']).default('WEB_SIMULATION'),
    reason: z.string().default('Attempted access while target incomplete'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bypass log payload' });
    return;
  }

  const attempt = await prisma.bypassAttempt.create({
    data: {
      userId,
      target: parsed.data.target,
      source: parsed.data.source,
      reason: parsed.data.reason,
      wasEmergencyAccess: false,
    },
  });

  await recordAudit({
    userId,
    action: 'BYPASS_ATTEMPT_RECORDED',
    entityType: 'BypassAttempt',
    entityId: attempt.id,
    metadata: { target: attempt.target, source: attempt.source },
  });

  res.status(201).json({
    attempt,
    consequence:
      'Bypass attempt recorded in your accountability log and visible in Analytics.',
  });
});

restrictionsRouter.get('/integration-contract', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const [setting, progress] = await Promise.all([
    prisma.restrictionSetting.findUnique({ where: { userId } }),
    recomputeUserProgress(userId),
  ]);

  res.json({
    schemaVersion: '1.0',
    clientIntegration: {
      browserExtension: {
        status: 'not_connected',
        endpoint: '/api/restrictions/integration-contract',
        pollIntervalSeconds: 30,
        note: 'Simulated web app cannot block browser tabs without a separate Manifest V3 extension.',
      },
      androidCompanion: {
        status: 'not_connected',
        endpoint: '/api/restrictions/integration-contract',
        usageStatsPermissionRequired: true,
        note: 'OS-level app blocking requires a separate Android companion app.',
      },
    },
    policySnapshot: {
      restrictionStatus: progress.restrictionStatus,
      weightedCompletion: progress.weightedCompletion,
      dailyTarget: progress.dailyTarget,
      earnedEntertainmentMinutes: progress.earnedEntertainmentMinutes,
      usedEntertainmentMinutes: progress.usedEntertainmentMinutes,
      remainingEntertainmentMinutes: progress.remainingEntertainmentMinutes,
      blockedDomains: setting ? JSON.parse(setting.blockedDomainsJson) : [],
      blockedCategories: setting ? JSON.parse(setting.blockedCategoriesJson) : [],
    },
  });
});
