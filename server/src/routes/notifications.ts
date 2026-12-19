import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createNotification } from '../services/audit.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const [notifications, unreadCount, profile] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.profile.findUnique({ where: { userId } }),
  ]);

  let preferences = { deadlines: true, focus: true, reviews: true, rewards: true, unlock: true };
  if (profile?.notificationPrefsJson) {
    try {
      preferences = JSON.parse(profile.notificationPrefsJson);
    } catch {
      // keep safe defaults
    }
  }

  res.json({ notifications, unreadCount, preferences });
});

notificationsRouter.post('/sync-reminders', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const [tasks, profile] = await Promise.all([
    prisma.task.findMany({ where: { userId, status: { not: 'completed' }, reminderEnabled: true } }),
    prisma.profile.findUnique({ where: { userId } }),
  ]);

  const prefs = profile?.notificationPrefsJson
    ? (JSON.parse(profile.notificationPrefsJson) as { deadlines?: boolean; unlock?: boolean })
    : { deadlines: true, unlock: true };

  let created = 0;
  const now = Date.now();
  const next24h = now + 24 * 60 * 60 * 1000;

  if (prefs.deadlines !== false) {
    const overdue = tasks.filter((t) => t.deadline.getTime() < now);
    if (overdue.length > 0) {
      const ok = await createNotification({
        userId,
        type: 'DEADLINE',
        title: `Overdue Tasks (${overdue.length})`,
        message: `You have ${overdue.length} overdue task(s), starting with "${overdue[0].title}".`,
        link: '/tasks',
      });
      if (ok) created += 1;
    }

    const dueSoon = tasks.filter((t) => {
      const ms = t.deadline.getTime();
      return ms >= now && ms <= next24h;
    });
    if (dueSoon.length > 0) {
      const ok = await createNotification({
        userId,
        type: 'DEADLINE',
        title: `Due Within 24 Hours (${dueSoon.length})`,
        message: `"${dueSoon[0].title}" is due soon. Complete & submit evidence to stay on track.`,
        link: '/tasks',
      });
      if (ok) created += 1;
    }
  }

  if (prefs.unlock !== false && (profile?.streakDays ?? 0) > 0) {
    const ok = await createNotification({
      userId,
      type: 'REWARD',
      title: `Protect Your ${profile?.streakDays}-Day Streak`,
      message: 'Finish one focus session or verify a task today to keep your streak alive.',
      link: '/focus',
    });
    if (ok) created += 1;
  }

  res.json({ ok: true, created });
});

notificationsRouter.patch('/:id/read', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const notifId = String(req.params.id);
  await prisma.notification.updateMany({
    where: { id: notifId, userId },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

notificationsRouter.post('/read-all', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

notificationsRouter.put('/preferences', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    deadlines: z.boolean(),
    focus: z.boolean(),
    reviews: z.boolean(),
    rewards: z.boolean(),
    unlock: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences' });
    return;
  }

  await prisma.profile.update({
    where: { userId },
    data: { notificationPrefsJson: JSON.stringify(parsed.data) },
  });
  res.json({ preferences: parsed.data });
});
