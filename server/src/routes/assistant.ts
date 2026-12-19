import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { generateAssistantResponse, isLiveAiConfigured } from '../services/aiService.js';
import { recomputeUserProgress } from '../services/progressHelper.js';

export const assistantRouter = Router();
assistantRouter.use(requireAuth);

assistantRouter.get('/status', (_req, res) => {
  res.json({
    liveAiConfigured: isLiveAiConfigured(),
    mode: isLiveAiConfigured() ? 'AI' : 'DEMO',
    suggestedPrompts: [
      'Plan my study blocks for today',
      'Break down my highest priority task into steps',
      'How much more verified work do I need to unlock entertainment?',
      'What is a good revision strategy for exams?',
    ],
  });
});

assistantRouter.get('/history', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const rows = await prisma.assistantMessage.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    take: 60,
  });

  const messages = rows.map((r) => {
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(r.metadataJson) as Record<string, unknown>;
    } catch {
      meta = {};
    }
    return {
      id: r.id,
      sender: r.sender as 'user' | 'assistant',
      text: r.text,
      mode: r.mode as 'AI' | 'DEMO',
      suggestedTask: meta.suggestedTask,
      suggestedBlock: meta.suggestedBlock,
      createdAt: r.createdAt,
    };
  });

  res.json({ messages });
});

assistantRouter.delete('/history', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  await prisma.assistantMessage.deleteMany({ where: { userId } });
  res.json({ ok: true });
});

assistantRouter.post('/chat', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({ message: z.string().min(1).max(1500) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message cannot be empty' });
    return;
  }

  const text = parsed.data.message.trim();
  const [profile, pendingTasks, progress] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.task.findMany({
      where: { userId, status: { not: 'completed' } },
      orderBy: [{ deadline: 'asc' }],
    }),
    recomputeUserProgress(userId),
  ]);

  await prisma.assistantMessage.create({
    data: {
      userId,
      sender: 'user',
      text,
      mode: 'DEMO',
    },
  });

  const reply = await generateAssistantResponse({
    message: text,
    studentName: profile?.name || 'Student',
    pendingTasks,
    weightedCompletion: progress.weightedCompletion,
    dailyTarget: progress.dailyTarget,
    remainingMinutes: progress.remainingEntertainmentMinutes,
  });

  const savedReply = await prisma.assistantMessage.create({
    data: {
      userId,
      sender: 'assistant',
      text: reply.reply,
      mode: reply.mode,
      metadataJson: JSON.stringify({
        ...(reply.suggestedTask ? { suggestedTask: reply.suggestedTask } : {}),
        ...(reply.suggestedBlock ? { suggestedBlock: reply.suggestedBlock } : {}),
      }),
    },
  });

  res.json({
    id: savedReply.id,
    ...reply,
  });
});
