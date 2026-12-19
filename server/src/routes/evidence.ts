import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateTaskEvidence } from '../services/aiService.js';
import { recomputeUserProgress } from '../services/progressHelper.js';
import {
  awardUniquePoints,
  createNotification,
  recordAudit,
  syncStreakForUser,
} from '../services/audit.js';

export const evidenceRouter = Router();
evidenceRouter.use(requireAuth);

if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

const ALLOWED_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.webp',
  '.pdf', '.txt', '.md', '.doc', '.docx',
  '.py', '.js', '.ts', '.tsx', '.jsx',
  '.json', '.csv', '.sql', '.java', '.cpp', '.c',
  '.html', '.css', '.zip',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      cb(new Error(`Unsupported file extension: ${ext || '(none)'}`));
      return;
    }
    cb(null, true);
  },
});

function safeUnlink(filePath: string) {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup errors
  }
}

evidenceRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const evidences = await prisma.taskEvidence.findMany({
    where: { userId },
    include: {
      task: {
        select: {
          id: true,
          code: true,
          title: true,
          subjectName: true,
          category: true,
          status: true,
          rewardPoints: true,
          requiredEvidence: true,
          evaluationCriteria: true,
        },
      },
      verificationResult: true,
      reviewRequests: {
        include: {
          reviewer: { select: { id: true, email: true, profile: { select: { name: true } } } },
          histories: { orderBy: { createdAt: 'desc' } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ evidences });
});

evidenceRouter.post(
  '/upload',
  (req, res, next) => {
    upload.array('files', 5)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'File upload failed' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.userId;
    const files = (req.files as Express.Multer.File[]) || [];
    const schema = z.object({
      taskId: z.string().min(1),
      description: z.string().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      files.forEach((f) => safeUnlink(f.path));
      res.status(400).json({ error: 'taskId is required' });
      return;
    }

    if (files.length === 0) {
      res.status(400).json({ error: 'Please select at least one evidence file' });
      return;
    }

    const task = await prisma.task.findFirst({
      where: { id: parsed.data.taskId, userId },
    });
    if (!task) {
      files.forEach((f) => safeUnlink(f.path));
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const existingCount = await prisma.taskEvidence.count({
      where: { taskId: task.id, userId },
    });

    const createdEvidences = [];
    let anyVerified = false;
    let anyNeedsReview = false;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const evalResult = await evaluateTaskEvidence({
        taskTitle: task.title,
        taskDescription: task.description,
        taskCategory: task.category,
        requiredEvidence: task.requiredEvidence,
        evaluationCriteria: task.evaluationCriteria,
        fileName: file.originalname,
        filePath: file.path,
        mimeType: file.mimetype,
        fileSize: file.size,
        description: parsed.data.description,
      });

      const evidence = await prisma.taskEvidence.create({
        data: {
          taskId: task.id,
          userId,
          fileName: file.originalname,
          fileUrl: `/uploads/${file.filename}`,
          mimeType: file.mimetype,
          fileSize: file.size,
          description: parsed.data.description,
          submissionNumber: existingCount + i + 1,
          status: evalResult.status,
          verificationResult: {
            create: {
              mode: evalResult.mode,
              status: evalResult.status,
              score: evalResult.score,
              feedback: evalResult.feedback,
              extractionMethod: evalResult.extractionMethod,
              extractedChars: evalResult.extractedChars,
              missingRequirementsJson: JSON.stringify(evalResult.missingRequirements),
              suggestionsJson: JSON.stringify(evalResult.suggestions),
              rejectionReason: evalResult.rejectionReason,
            },
          },
        },
        include: { verificationResult: true, task: true },
      });

      createdEvidences.push(evidence);

      if (evalResult.status === 'VERIFIED') {
        anyVerified = true;
        await awardUniquePoints({
          userId,
          sourceType: 'TASK_VERIFIED',
          sourceId: task.id,
          pointsDelta: task.rewardPoints,
          reason: `Verified evidence for ${task.code}: ${task.title}`,
        });
        await syncStreakForUser(userId);
      } else if (evalResult.status === 'PARTIALLY_VERIFIED' || evalResult.status === 'MANUAL_REVIEW_REQUIRED') {
        anyNeedsReview = true;
      }
    }

    if (anyVerified) {
      await prisma.task.update({
        where: { id: task.id },
        data: { status: 'completed', progress: 100 },
      });
    } else if (anyNeedsReview) {
      await prisma.task.update({
        where: { id: task.id },
        data: { status: 'in_review', progress: Math.max(task.progress, 75) },
      });
    }

    await createNotification({
      userId,
      type: 'EVIDENCE',
      title: `Evidence Evaluated (${createdEvidences[0]?.status})`,
      message: `${files.length} file(s) evaluated for ${task.title} (${createdEvidences[0]?.verificationResult?.mode === 'AI' ? 'AI' : 'Rule-Based Demo'}).`,
      link: '/evidence',
    });

    await recordAudit({
      userId,
      action: 'EVIDENCE_UPLOADED',
      entityType: 'Task',
      entityId: task.id,
      metadata: {
        fileCount: files.length,
        status: createdEvidences[0]?.status,
        mode: createdEvidences[0]?.verificationResult?.mode,
      },
    });

    const progress = await recomputeUserProgress(userId);
    res.status(201).json({ evidences: createdEvidences, progress });
  }
);

evidenceRouter.post('/:id/evaluate', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const evidenceId = String(req.params.id);
  const evidence = await prisma.taskEvidence.findFirst({
    where: { id: evidenceId, userId },
    include: { task: true },
  });

  if (!evidence) {
    res.status(404).json({ error: 'Evidence submission not found' });
    return;
  }

  const diskName = path.basename(evidence.fileUrl);
  const evalResult = await evaluateTaskEvidence({
    taskTitle: evidence.task.title,
    taskDescription: evidence.task.description,
    taskCategory: evidence.task.category,
    requiredEvidence: evidence.task.requiredEvidence,
    evaluationCriteria: evidence.task.evaluationCriteria,
    fileName: evidence.fileName,
    filePath: path.join(env.uploadDir, diskName),
    mimeType: evidence.mimeType,
    fileSize: evidence.fileSize,
    description: evidence.description,
  });

  const updated = await prisma.taskEvidence.update({
    where: { id: evidenceId },
    data: {
      status: evalResult.status,
      verificationResult: {
        upsert: {
          create: {
            mode: evalResult.mode,
            status: evalResult.status,
            score: evalResult.score,
            feedback: evalResult.feedback,
            extractionMethod: evalResult.extractionMethod,
            extractedChars: evalResult.extractedChars,
            missingRequirementsJson: JSON.stringify(evalResult.missingRequirements),
            suggestionsJson: JSON.stringify(evalResult.suggestions),
            rejectionReason: evalResult.rejectionReason,
          },
          update: {
            mode: evalResult.mode,
            status: evalResult.status,
            score: evalResult.score,
            feedback: evalResult.feedback,
            extractionMethod: evalResult.extractionMethod,
            extractedChars: evalResult.extractedChars,
            missingRequirementsJson: JSON.stringify(evalResult.missingRequirements),
            suggestionsJson: JSON.stringify(evalResult.suggestions),
            rejectionReason: evalResult.rejectionReason,
          },
        },
      },
    },
    include: { verificationResult: true, task: true },
  });

  if (evalResult.status === 'VERIFIED') {
    await prisma.task.update({
      where: { id: evidence.taskId },
      data: { status: 'completed', progress: 100 },
    });
    // Idempotent: will NOT award duplicate reward points on re-evaluation.
    await awardUniquePoints({
      userId,
      sourceType: 'TASK_VERIFIED',
      sourceId: evidence.taskId,
      pointsDelta: evidence.task.rewardPoints,
      reason: `Verified evidence for ${evidence.task.code}: ${evidence.task.title}`,
    });
    await syncStreakForUser(userId);
  }

  const progress = await recomputeUserProgress(userId);
  res.json({ evidence: updated, progress });
});

evidenceRouter.post('/:id/request-review', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const evidenceId = String(req.params.id);
  const schema = z.object({
    reviewerEmail: z.string().email().optional(),
    note: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid review request' });
    return;
  }

  const evidence = await prisma.taskEvidence.findFirst({
    where: { id: evidenceId, userId },
    include: { task: true },
  });
  if (!evidence) {
    res.status(404).json({ error: 'Evidence not found' });
    return;
  }

  const reviewer = parsed.data.reviewerEmail
    ? await prisma.user.findUnique({
        where: { email: parsed.data.reviewerEmail.toLowerCase().trim() },
        include: { profile: true },
      })
    : await prisma.user.findFirst({
        where: {
          id: { not: userId },
          OR: [
            { role: 'TEACHER' },
            {
              profile: {
                rewardPoints: { gte: 200 },
                reviewReliabilityScore: { gte: 60 },
              },
            },
          ],
        },
        include: { profile: true },
      });

  if (!reviewer || reviewer.id === userId) {
    res.status(404).json({ error: 'No eligible peer or teacher reviewer found' });
    return;
  }

  const existingPending = await prisma.reviewRequest.findFirst({
    where: {
      evidenceId: evidence.id,
      reviewerId: reviewer.id,
      status: 'AWAITING_REVIEW',
    },
  });
  if (existingPending) {
    res.status(409).json({ error: 'A pending review request already exists for this reviewer.' });
    return;
  }

  const reqRecord = await prisma.reviewRequest.create({
    data: {
      evidenceId: evidence.id,
      requesterId: userId,
      reviewerId: reviewer.id,
      note: parsed.data.note,
    },
  });

  await prisma.taskEvidence.update({
    where: { id: evidence.id },
    data: { status: 'MANUAL_REVIEW_REQUIRED' },
  });

  await prisma.task.update({
    where: { id: evidence.taskId },
    data: { status: 'in_review', progress: Math.max(evidence.task.progress, 80) },
  });

  await createNotification({
    userId: reviewer.id,
    type: 'REVIEW',
    title: 'New Peer Review Request',
    message: `You have a submission to review for "${evidence.task.title}".`,
    link: '/evidence',
  });

  res.status(201).json({ reviewRequest: reqRecord });
});
