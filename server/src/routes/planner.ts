import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const plannerRouter = Router();
plannerRouter.use(requireAuth);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function addMinutes(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map(Number);
  const total = h * 60 + m + mins;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

function findNextFreeSlot(
  startMins: number,
  durationMins: number,
  occupied: Array<{ start: number; end: number }>
): { start: number; end: number } | null {
  let candidate = startMins;
  const dayLimit = 23 * 60 + 55;
  while (candidate + durationMins <= dayLimit) {
    const conflict = occupied.find(
      (b) => candidate < b.end && candidate + durationMins > b.start
    );
    if (!conflict) {
      return { start: candidate, end: candidate + durationMins };
    }
    candidate = conflict.end;
  }
  return null;
}

function formatMinutes(total: number): string {
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

plannerRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const dateKey = (req.query.dateKey as string) || undefined;
  const schedules = await prisma.studySchedule.findMany({
    where: {
      userId,
      ...(dateKey ? { dateKey } : {}),
    },
    include: {
      task: {
        select: { id: true, code: true, title: true, priority: true, deadline: true },
      },
    },
    orderBy: [{ dateKey: 'asc' }, { startTime: 'asc' }],
  });

  res.json({ schedules });
});

plannerRouter.post('/generate', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    availableHours: z.number().min(1).max(14).optional(),
    startTime: z.string().regex(TIME_RE).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid planner parameters' });
    return;
  }

  const profile = await prisma.profile.findUnique({ where: { userId } });
  const dateKey = parsed.data.dateKey || new Date().toISOString().slice(0, 10);
  const availableHours = parsed.data.availableHours ?? profile?.typicalStudyHours ?? 4;
  const availableMinutes = Math.round(availableHours * 60);

  const tasks = await prisma.task.findMany({
    where: { userId, status: { not: 'completed' } },
    orderBy: [{ deadline: 'asc' }],
  });

  const priorityRank: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const difficultyRank: Record<string, number> = { hard: 3, medium: 2, easy: 1 };
  const sorted = [...tasks].sort((a, b) => {
    const pDiff = (priorityRank[b.priority] ?? 1) - (priorityRank[a.priority] ?? 1);
    if (pDiff !== 0) return pDiff;
    const dDiff = (difficultyRank[b.difficulty] ?? 1) - (difficultyRank[a.difficulty] ?? 1);
    if (dDiff !== 0) return dDiff;
    return a.deadline.getTime() - b.deadline.getTime();
  });

  // Remove old AI-generated blocks for that dateKey before regenerating
  await prisma.studySchedule.deleteMany({
    where: { userId, dateKey, isAiGenerated: true },
  });

  // Preserve manual blocks so generated study/break blocks never overlap them
  const manualBlocks = await prisma.studySchedule.findMany({
    where: { userId, dateKey, isAiGenerated: false },
  });
  const occupied = manualBlocks.map((b) => ({
    start: toMinutes(b.startTime),
    end: toMinutes(b.endTime),
  }));

  let cursorMins = toMinutes(parsed.data.startTime || '09:00');
  let allocatedStudyMins = 0;
  const createdBlocks = [];
  const totalDemandMinutes = sorted.reduce((s, t) => s + t.estimatedMinutes, 0);

  for (const task of sorted) {
    const chunkMins = Math.min(60, Math.max(25, task.estimatedMinutes));
    if (allocatedStudyMins + chunkMins > availableMinutes) break;

    const slot = findNextFreeSlot(cursorMins, chunkMins, occupied);
    if (!slot) break;
    occupied.push(slot);

    const startTimeStr = formatMinutes(slot.start);
    const endTimeStr = formatMinutes(slot.end);
    const block = await prisma.studySchedule.create({
      data: {
        userId,
        taskId: task.id,
        title: `${task.code}: ${task.title}`,
        subjectName: task.subjectName,
        dateKey,
        startTime: startTimeStr,
        endTime: endTimeStr,
        blockType: 'study',
        plannedMinutes: chunkMins,
        isAiGenerated: true,
      },
    });
    createdBlocks.push(block);
    allocatedStudyMins += chunkMins;
    cursorMins = slot.end;

    // Insert realistic 10m break after each study block
    if (allocatedStudyMins < availableMinutes) {
      const breakSlot = findNextFreeSlot(cursorMins, 10, occupied);
      if (breakSlot) {
        occupied.push(breakSlot);
        const br = await prisma.studySchedule.create({
          data: {
            userId,
            title: 'Short Recharge Break',
            subjectName: 'Rest',
            dateKey,
            startTime: formatMinutes(breakSlot.start),
            endTime: formatMinutes(breakSlot.end),
            blockType: 'break',
            plannedMinutes: 10,
            isAiGenerated: true,
          },
        });
        createdBlocks.push(br);
        cursorMins = breakSlot.end;
      }
    }
  }

  // Add evening entertainment unlock window
  const unlockMins = profile?.dailyEntertainmentAllowance ?? 45;
  const unlockSlot = findNextFreeSlot(cursorMins, unlockMins, occupied);
  if (unlockSlot) {
    const unlockBlock = await prisma.studySchedule.create({
      data: {
        userId,
        title: 'Earned Entertainment Window (Conditional)',
        subjectName: 'Focus Unlock',
        dateKey,
        startTime: formatMinutes(unlockSlot.start),
        endTime: formatMinutes(unlockSlot.end),
        blockType: 'unlock_window',
        plannedMinutes: unlockMins,
        isAiGenerated: true,
      },
    });
    createdBlocks.push(unlockBlock);
  } else {
    const unlockEnd = addMinutes(formatMinutes(cursorMins), unlockMins);
    if (toMinutes(unlockEnd) > cursorMins) {
      const unlockBlock = await prisma.studySchedule.create({
        data: {
          userId,
          title: 'Earned Entertainment Window (Conditional)',
          subjectName: 'Focus Unlock',
          dateKey,
          startTime: formatMinutes(cursorMins),
          endTime: unlockEnd,
          blockType: 'unlock_window',
          plannedMinutes: unlockMins,
          isAiGenerated: true,
        },
      });
      createdBlocks.push(unlockBlock);
    }
  }

  const overloaded = totalDemandMinutes > availableMinutes;

  res.json({
    schedules: createdBlocks,
    planSource: 'RULE_BASED_SCHEDULER',
    overloadWarning: overloaded
      ? `Pending tasks require ~${Math.round(totalDemandMinutes / 60)}h, exceeding your ${availableHours}h daily budget. Lower-priority tasks were deferred.`
      : null,
  });
});

function toMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

plannerRouter.post('/blocks', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    title: z.string().min(2),
    subjectName: z.string().default('Study'),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(TIME_RE),
    endTime: z.string().regex(TIME_RE),
    plannedMinutes: z.number().int().min(5).max(300),
    blockType: z.enum(['study', 'break', 'unlock_window']).default('study'),
    taskId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid schedule block (use HH:MM time format)' });
    return;
  }

  if (parsed.data.taskId) {
    const ownedTask = await prisma.task.findFirst({
      where: { id: parsed.data.taskId, userId },
      select: { id: true },
    });
    if (!ownedTask) {
      res.status(404).json({ error: 'Linked task not found' });
      return;
    }
  }

  const startM = toMinutes(parsed.data.startTime);
  const endM = toMinutes(parsed.data.endTime);
  if (endM <= startM) {
    res.status(400).json({ error: 'End time must be after start time.' });
    return;
  }

  const existingDayBlocks = await prisma.studySchedule.findMany({
    where: { userId, dateKey: parsed.data.dateKey },
  });
  const overlaps = existingDayBlocks.some((b) => {
    const bs = toMinutes(b.startTime);
    const be = toMinutes(b.endTime);
    return startM < be && endM > bs;
  });
  if (overlaps) {
    res.status(409).json({
      error: `Time slot ${parsed.data.startTime}–${parsed.data.endTime} overlaps an existing schedule block.`,
    });
    return;
  }

  const block = await prisma.studySchedule.create({
    data: {
      userId,
      ...parsed.data,
      plannedMinutes: Math.max(5, endM - startM),
    },
  });
  res.status(201).json({ block });
});

plannerRouter.post('/reschedule-unfinished', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({ fromDateKey: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'fromDateKey required' });
    return;
  }

  const nextDate = new Date(`${parsed.data.fromDateKey}T12:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const toDateKey = nextDate.toISOString().slice(0, 10);

  const unfinished = await prisma.studySchedule.findMany({
    where: {
      userId,
      dateKey: parsed.data.fromDateKey,
      completed: false,
      blockType: 'study',
    },
  });

  await prisma.studySchedule.updateMany({
    where: { id: { in: unfinished.map((u) => u.id) }, userId },
    data: { dateKey: toDateKey },
  });

  res.json({ ok: true, movedCount: unfinished.length, toDateKey });
});

plannerRouter.patch('/blocks/:id', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const blockId = String(req.params.id);
  const existing = await prisma.studySchedule.findFirst({ where: { id: blockId, userId } });
  if (!existing) {
    res.status(404).json({ error: 'Schedule block not found' });
    return;
  }

  const schema = z.object({
    completed: z.boolean().optional(),
    actualMinutes: z.number().int().min(0).max(300).optional(),
    startTime: z.string().regex(TIME_RE).optional(),
    endTime: z.string().regex(TIME_RE).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid block update' });
    return;
  }

  const nextStart = parsed.data.startTime ?? existing.startTime;
  const nextEnd = parsed.data.endTime ?? existing.endTime;
  const startM = toMinutes(nextStart);
  const endM = toMinutes(nextEnd);
  if (endM <= startM) {
    res.status(400).json({ error: 'End time must be after start time.' });
    return;
  }

  if (parsed.data.startTime !== undefined || parsed.data.endTime !== undefined) {
    const siblings = await prisma.studySchedule.findMany({
      where: { userId, dateKey: existing.dateKey, id: { not: blockId } },
    });
    const overlaps = siblings.some((b) => {
      const bs = toMinutes(b.startTime);
      const be = toMinutes(b.endTime);
      return startM < be && endM > bs;
    });
    if (overlaps) {
      res.status(409).json({
        error: `Time slot ${nextStart}–${nextEnd} overlaps an existing schedule block.`,
      });
      return;
    }
  }

  const block = await prisma.studySchedule.update({
    where: { id: blockId },
    data: {
      ...parsed.data,
      ...(parsed.data.startTime !== undefined || parsed.data.endTime !== undefined
        ? { plannedMinutes: Math.max(5, endM - startM) }
        : {}),
    },
  });
  res.json({ block });
});

plannerRouter.delete('/blocks/:id', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const blockId = String(req.params.id);
  await prisma.studySchedule.deleteMany({ where: { id: blockId, userId } });
  res.json({ ok: true });
});
