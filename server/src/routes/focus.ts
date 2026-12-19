import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { recomputeUserProgress } from '../services/progressHelper.js';
import { awardUniquePoints, createNotification, syncStreakForUser } from '../services/audit.js';

export const focusRouter = Router();
focusRouter.use(requireAuth);

focusRouter.get('/sessions', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const [sessions, aggregate] = await Promise.all([
    prisma.focusSession.findMany({
      where: { userId },
      include: {
        task: { select: { id: true, code: true, title: true, subjectName: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: 40,
    }),
    prisma.focusSession.aggregate({
      where: {
        userId,
        completed: true,
        mode: { notIn: ['SHORT_BREAK', 'LONG_BREAK'] },
      },
      _count: { id: true },
      _sum: { actualMinutes: true },
    }),
  ]);

  const completedCount = aggregate._count.id;
  const totalMinutes = aggregate._sum.actualMinutes ?? 0;

  res.json({
    sessions,
    stats: {
      completedCount,
      totalMinutes,
      avgDuration:
        completedCount > 0 ? Math.round(totalMinutes / completedCount) : 0,
    },
  });
});

focusRouter.post('/sessions', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    taskId: z.string().optional().nullable(),
    mode: z.enum(['POMODORO', 'SHORT_BREAK', 'LONG_BREAK', 'CUSTOM']).default('POMODORO'),
    plannedMinutes: z.number().int().min(1).max(180),
    actualMinutes: z.number().int().min(0).max(180),
    completed: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid focus session payload' });
    return;
  }

  const d = parsed.data;
  // Guard: never count 0-minute or abandoned/paused sessions as completed focus time.
  const genuinelyCompleted = d.completed && d.actualMinutes >= 1;
  const recordedMinutes = genuinelyCompleted ? d.actualMinutes : 0;

  if (d.taskId) {
    const ownedTask = await prisma.task.findFirst({
      where: { id: d.taskId, userId },
      select: { id: true },
    });
    if (!ownedTask) {
      res.status(404).json({ error: 'Linked task not found' });
      return;
    }
  }

  const session = await prisma.focusSession.create({
    data: {
      userId,
      taskId: d.taskId || null,
      mode: d.mode,
      plannedMinutes: d.plannedMinutes,
      actualMinutes: recordedMinutes,
      completed: genuinelyCompleted,
      startedAt: new Date(Date.now() - recordedMinutes * 60 * 1000),
      endedAt: new Date(),
    },
    include: {
      task: { select: { id: true, code: true, title: true, subjectName: true } },
    },
  });

  if (
    genuinelyCompleted &&
    d.mode !== 'SHORT_BREAK' &&
    d.mode !== 'LONG_BREAK' &&
    recordedMinutes >= 5
  ) {
    const xp = Math.max(5, Math.round(recordedMinutes / 2));
    await awardUniquePoints({
      userId,
      sourceType: 'FOCUS_SESSION',
      sourceId: session.id,
      pointsDelta: xp,
      reason: `Completed ${recordedMinutes}m focus session`,
    });

    await createNotification({
      userId,
      type: 'FOCUS',
      title: 'Focus Session Complete',
      message: `Logged ${recordedMinutes} focused minutes and earned +${xp} student XP.`,
      link: '/focus',
    });

    await syncStreakForUser(userId);
  }

  const progress = await recomputeUserProgress(userId);
  res.status(201).json({ session, progress });
});
