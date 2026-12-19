import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { awardUniquePoints, createNotification, syncStreakForUser } from '../services/audit.js';
import { recomputeUserProgress } from '../services/progressHelper.js';

export const reviewsRouter = Router();
reviewsRouter.use(requireAuth);

reviewsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;

  const [profile, incoming, outgoing, eligibleReviewers] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.reviewRequest.findMany({
      where: { reviewerId: userId },
      include: {
        requester: { select: { id: true, email: true, profile: { select: { name: true } } } },
        evidence: { include: { task: true, verificationResult: true } },
        histories: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.reviewRequest.findMany({
      where: { requesterId: userId },
      include: {
        reviewer: { select: { id: true, email: true, profile: { select: { name: true } } } },
        evidence: { include: { task: true, verificationResult: true } },
        histories: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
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
      select: {
        id: true,
        email: true,
        role: true,
        profile: {
          select: { name: true, rewardPoints: true, reviewReliabilityScore: true },
        },
      },
    }),
  ]);

  const isEligibleReviewer =
    req.user!.role === 'TEACHER' ||
    ((profile?.rewardPoints ?? 0) >= 200 &&
      (profile?.reviewReliabilityScore ?? 0) >= 60);

  res.json({
    isEligibleReviewer,
    eligibilityRule:
      'Reviewers require at least 200 reward points and 60% review reliability (or Teacher role).',
    incoming,
    outgoing,
    eligibleReviewers,
  });
});

reviewsRouter.post('/:id/decide', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const reviewId = String(req.params.id);
  const schema = z.object({
    decision: z.enum(['APPROVED', 'REJECTED', 'NEEDS_RESUBMISSION']),
    feedback: z.string().min(3).max(800),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Decision and feedback (3+ chars) required' });
    return;
  }

  const profile = await prisma.profile.findUnique({ where: { userId } });
  const eligible =
    req.user!.role === 'TEACHER' ||
    ((profile?.rewardPoints ?? 0) >= 200 &&
      (profile?.reviewReliabilityScore ?? 0) >= 60);

  if (!eligible) {
    res.status(403).json({
      error: 'Reviewer eligibility requirements not met (200+ pts & 60+ reliability)',
    });
    return;
  }

  const reviewReq = await prisma.reviewRequest.findFirst({
    where: { id: reviewId, reviewerId: userId },
    include: { evidence: { include: { task: true } } },
  });
  if (!reviewReq) {
    res.status(404).json({ error: 'Review request not found' });
    return;
  }
  if (reviewReq.requesterId === userId) {
    res.status(403).json({ error: 'You cannot review your own submission.' });
    return;
  }
  if (reviewReq.status !== 'AWAITING_REVIEW') {
    res.status(409).json({ error: 'This review request has already been decided.' });
    return;
  }

  await prisma.reviewRequest.update({
    where: { id: reviewId },
    data: { status: parsed.data.decision },
  });

  await prisma.reviewHistory.create({
    data: {
      reviewRequestId: reviewId,
      reviewerId: userId,
      decision: parsed.data.decision,
      feedback: parsed.data.feedback.trim(),
    },
  });

  const nextEvStatus =
    parsed.data.decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED';

  await prisma.taskEvidence.update({
    where: { id: reviewReq.evidenceId },
    data: { status: nextEvStatus },
  });

  // Sync VerificationResult so hasVerifiedEvidence() and Evidence History always match the decision.
  await prisma.verificationResult.upsert({
    where: { evidenceId: reviewReq.evidenceId },
    create: {
      evidenceId: reviewReq.evidenceId,
      mode: 'PEER_REVIEW',
      status: nextEvStatus,
      score: parsed.data.decision === 'APPROVED' ? 100 : 0,
      feedback: `[Peer/Teacher Review — ${parsed.data.decision}] ${parsed.data.feedback.trim()}`,
      missingRequirementsJson: JSON.stringify([]),
      suggestionsJson: JSON.stringify([]),
      rejectionReason:
        parsed.data.decision === 'APPROVED' ? null : parsed.data.feedback.trim(),
    },
    update: {
      mode: 'PEER_REVIEW',
      status: nextEvStatus,
      score: parsed.data.decision === 'APPROVED' ? 100 : 0,
      feedback: `[Peer/Teacher Review — ${parsed.data.decision}] ${parsed.data.feedback.trim()}`,
      rejectionReason:
        parsed.data.decision === 'APPROVED' ? null : parsed.data.feedback.trim(),
    },
  });

  if (parsed.data.decision === 'APPROVED') {
    await prisma.task.update({
      where: { id: reviewReq.evidence.taskId },
      data: { status: 'completed', progress: 100 },
    });
    await awardUniquePoints({
      userId: reviewReq.requesterId,
      sourceType: 'TASK_VERIFIED',
      sourceId: reviewReq.evidence.taskId,
      pointsDelta: reviewReq.evidence.task.rewardPoints,
      reason: `Peer/Teacher approved ${reviewReq.evidence.task.code}`,
    });
    await syncStreakForUser(reviewReq.requesterId);
  } else {
    await prisma.task.update({
      where: { id: reviewReq.evidence.taskId },
      data: { status: 'in_progress', progress: Math.min(reviewReq.evidence.task.progress, 70) },
    });
  }

  await recomputeUserProgress(reviewReq.requesterId);

  await createNotification({
    userId: reviewReq.requesterId,
    type: 'REVIEW',
    title: `Review Decision: ${parsed.data.decision}`,
    message: `Reviewer feedback on "${reviewReq.evidence.task.title}": ${parsed.data.feedback}`,
    link: '/evidence',
  });

  res.json({ ok: true });
});
