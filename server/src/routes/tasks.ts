import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { recomputeUserProgress } from '../services/progressHelper.js';
import { recordAudit } from '../services/audit.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

// Check whether any evidence submission on this task is verified (either by AI/Demo or approved Peer/Teacher review).
async function hasVerifiedEvidence(taskId: string, userId: string): Promise<boolean> {
  const verifiedEv = await prisma.taskEvidence.findFirst({
    where: {
      taskId,
      userId,
      status: 'VERIFIED',
    },
    include: { verificationResult: true },
    orderBy: { createdAt: 'desc' },
  });

  if (!verifiedEv) return false;
  if (!verifiedEv.verificationResult) return false;
  return verifiedEv.verificationResult.status === 'VERIFIED';
}

const taskCreateSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().optional().default(''),
  subjectName: z.string().min(1).default('General'),
  category: z
    .enum([
      'written_assignment',
      'handwritten_notes',
      'programming',
      'lab_record',
      'project',
      'presentation',
      'reading',
      'exam_prep',
      'personal_goal',
      'custom',
    ])
    .default('written_assignment'),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  estimatedMinutes: z.number().int().min(5).max(600).default(45),
  deadline: z.string(),
  startDate: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).default('todo'),
  requiredEvidence: z.string().optional().default(''),
  evaluationCriteria: z.string().optional().default(''),
  reminderEnabled: z.boolean().optional().default(true),
  recurringRule: z.enum(['none', 'daily', 'weekly']).optional().default('none'),
  rewardPoints: z.number().int().min(5).max(200).optional().default(30),
  subtasks: z.array(z.string().min(1)).optional().default([]),
});

tasksRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;

  const tasks = await prisma.task.findMany({
    where: { userId },
    include: {
      subtasks: { orderBy: { sortOrder: 'asc' } },
      evidences: {
        orderBy: { createdAt: 'desc' },
        include: { verificationResult: true },
      },
    },
    orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
  });

  res.json({ tasks });
});

tasksRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task payload' });
    return;
  }

  const userId = req.user!.userId;
  const d = parsed.data;

  if (d.status === 'completed') {
    res.status(400).json({
      error: 'Tasks can only be completed after evidence has been verified.',
    });
    return;
  }

  const count = await prisma.task.count({ where: { userId } });
  const prefix = d.subjectName.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'ST';
  const code = `${prefix}-${201 + count}`;

  const task = await prisma.task.create({
    data: {
      userId,
      code,
      title: d.title.trim(),
      description: d.description.trim(),
      subjectName: d.subjectName.trim(),
      category: d.category,
      priority: d.priority,
      difficulty: d.difficulty,
      estimatedMinutes: d.estimatedMinutes,
      deadline: new Date(d.deadline),
      startDate: d.startDate ? new Date(d.startDate) : new Date(),
      status: d.status,
      progress: d.status === 'in_progress' ? 40 : d.status === 'in_review' ? 85 : 0,
      requiredEvidence: d.requiredEvidence.trim(),
      evaluationCriteria: d.evaluationCriteria.trim(),
      reminderEnabled: d.reminderEnabled,
      recurringRule: d.recurringRule,
      rewardPoints: d.rewardPoints,
      subtasks: {
        create: d.subtasks.map((title, idx) => ({ title, sortOrder: idx })),
      },
    },
    include: {
      subtasks: true,
      evidences: { include: { verificationResult: true } },
    },
  });

  const progress = await recomputeUserProgress(userId);
  await recordAudit({ userId, action: 'TASK_CREATED', entityType: 'Task', entityId: task.id });
  res.status(201).json({ task, progress });
});

tasksRouter.post('/:id/duplicate', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const taskId = String(req.params.id);
  const existing = await prisma.task.findFirst({
    where: { id: taskId, userId },
    include: { subtasks: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const count = await prisma.task.count({ where: { userId } });
  const prefix = existing.subjectName.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'ST';
  const copy = await prisma.task.create({
    data: {
      userId,
      code: `${prefix}-${201 + count}`,
      title: `${existing.title} (Copy)`,
      description: existing.description,
      subjectName: existing.subjectName,
      category: existing.category,
      priority: existing.priority,
      difficulty: existing.difficulty,
      estimatedMinutes: existing.estimatedMinutes,
      deadline: new Date(existing.deadline.getTime() + 24 * 60 * 60 * 1000),
      startDate: new Date(),
      status: 'todo',
      progress: 0,
      requiredEvidence: existing.requiredEvidence,
      evaluationCriteria: existing.evaluationCriteria,
      reminderEnabled: existing.reminderEnabled,
      recurringRule: existing.recurringRule,
      rewardPoints: existing.rewardPoints,
      subtasks: {
        create: existing.subtasks.map((s, idx) => ({
          title: s.title,
          completed: false,
          sortOrder: idx,
        })),
      },
    },
    include: { subtasks: true, evidences: { include: { verificationResult: true } } },
  });

  const progress = await recomputeUserProgress(userId);
  res.status(201).json({ task: copy, progress });
});

tasksRouter.put('/:id', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const taskId = String(req.params.id);

  const existing = await prisma.task.findFirst({ where: { id: taskId, userId } });
  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const updateSchema = taskCreateSchema.partial().extend({
    progress: z.number().int().min(0).max(100).optional(),
  });
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task update' });
    return;
  }

  const d = parsed.data;
  if (d.status === 'completed' || d.progress === 100) {
    const verified = await hasVerifiedEvidence(taskId, userId);
    if (!verified) {
      res.status(403).json({
        error: 'Submit task evidence and get it verified before marking this task completed.',
      });
      return;
    }
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...(d.title !== undefined ? { title: d.title.trim() } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.subjectName !== undefined ? { subjectName: d.subjectName } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.priority !== undefined ? { priority: d.priority } : {}),
      ...(d.difficulty !== undefined ? { difficulty: d.difficulty } : {}),
      ...(d.estimatedMinutes !== undefined ? { estimatedMinutes: d.estimatedMinutes } : {}),
      ...(d.startDate !== undefined ? { startDate: new Date(d.startDate) } : {}),
      ...(d.deadline !== undefined ? { deadline: new Date(d.deadline) } : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.progress !== undefined ? { progress: d.progress } : {}),
      ...(d.requiredEvidence !== undefined ? { requiredEvidence: d.requiredEvidence.trim() } : {}),
      ...(d.evaluationCriteria !== undefined ? { evaluationCriteria: d.evaluationCriteria.trim() } : {}),
      ...(d.reminderEnabled !== undefined ? { reminderEnabled: d.reminderEnabled } : {}),
      ...(d.recurringRule !== undefined ? { recurringRule: d.recurringRule } : {}),
      ...(d.rewardPoints !== undefined ? { rewardPoints: d.rewardPoints } : {}),
    },
    include: {
      subtasks: { orderBy: { sortOrder: 'asc' } },
      evidences: { orderBy: { createdAt: 'desc' }, include: { verificationResult: true } },
    },
  });

  const progress = await recomputeUserProgress(userId);
  res.json({ task: updated, progress });
});

tasksRouter.patch('/:id/status', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const taskId = String(req.params.id);
  const schema = z.object({
    status: z.enum(['todo', 'in_progress', 'in_review', 'completed']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const existing = await prisma.task.findFirst({ where: { id: taskId, userId } });
  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const nextStatus = parsed.data.status;
  if (nextStatus === 'completed') {
    const verified = await hasVerifiedEvidence(taskId, userId);
    if (!verified) {
      res.status(403).json({
        error: 'Submit task evidence and get it verified before completing this task.',
      });
      return;
    }
  }

  const defaultProg =
    nextStatus === 'completed'
      ? 100
      : nextStatus === 'in_review'
        ? Math.max(85, Math.min(95, existing.progress))
        : nextStatus === 'in_progress'
          ? Math.max(40, Math.min(95, existing.progress))
          : 0;

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: { status: nextStatus, progress: defaultProg },
    include: {
      subtasks: { orderBy: { sortOrder: 'asc' } },
      evidences: { orderBy: { createdAt: 'desc' }, include: { verificationResult: true } },
    },
  });

  const progress = await recomputeUserProgress(userId);
  res.json({ task: updated, progress });
});

tasksRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const taskId = String(req.params.id);
  const existing = await prisma.task.findFirst({ where: { id: taskId, userId } });
  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  await prisma.task.delete({ where: { id: taskId } });
  const progress = await recomputeUserProgress(userId);
  res.json({ ok: true, progress });
});

tasksRouter.post('/:id/subtasks', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const taskId = String(req.params.id);
  const schema = z.object({ title: z.string().min(1).max(160) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Subtask title required' });
    return;
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, userId },
    include: { subtasks: true },
  });
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const subtask = await prisma.subtask.create({
    data: { taskId, title: parsed.data.title.trim(), sortOrder: task.subtasks.length },
  });
  res.status(201).json({ subtask });
});

tasksRouter.patch('/subtasks/:subId', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const subId = String(req.params.subId);
  const schema = z.object({ completed: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Completed flag required' });
    return;
  }

  const sub = await prisma.subtask.findUnique({
    where: { id: subId },
    include: { task: true },
  });
  if (!sub || sub.task.userId !== userId) {
    res.status(404).json({ error: 'Subtask not found' });
    return;
  }

  const updated = await prisma.subtask.update({
    where: { id: subId },
    data: { completed: parsed.data.completed },
  });

  const allSubs = await prisma.subtask.findMany({ where: { taskId: sub.taskId } });
  const doneSubs = allSubs.filter((s) => s.completed).length;
  if (allSubs.length > 0) {
    const rawPct = Math.round((doneSubs / allSubs.length) * 100);
    const verified = await hasVerifiedEvidence(sub.taskId, userId);
    const cappedPct = verified ? rawPct : Math.min(95, rawPct);
    await prisma.task.update({
      where: { id: sub.taskId },
      data: { progress: cappedPct },
    });
  }

  const progress = await recomputeUserProgress(userId);
  res.json({ subtask: updated, progress });
});

tasksRouter.post('/bulk', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    taskIds: z.array(z.string()).min(1),
    action: z.enum(['move', 'delete']),
    status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk request' });
    return;
  }

  if (parsed.data.action === 'move' && parsed.data.status === 'completed') {
    res.status(403).json({
      error: 'Bulk completion is disabled. Each task must have verified evidence.',
    });
    return;
  }

  if (parsed.data.action === 'delete') {
    await prisma.task.deleteMany({
      where: { id: { in: parsed.data.taskIds }, userId },
    });
  } else if (parsed.data.status) {
    const prog = parsed.data.status === 'in_review' ? 85 : parsed.data.status === 'in_progress' ? 40 : 0;
    await prisma.task.updateMany({
      where: { id: { in: parsed.data.taskIds }, userId },
      data: { status: parsed.data.status, progress: prog },
    });
  }

  const progress = await recomputeUserProgress(userId);
  res.json({ ok: true, progress });
});
