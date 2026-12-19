import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createNotification } from '../services/audit.js';

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

groupsRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const groups = await prisma.group.findMany({
    include: {
      memberships: {
        include: {
          user: {
            select: {
              id: true,
              role: true,
              profile: {
                select: {
                  name: true,
                  course: true,
                  rewardPoints: true,
                  streakDays: true,
                  reviewReliabilityScore: true,
                },
              },
            },
          },
        },
      },
      challenges: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  const formatted = groups.map((g) => ({
    ...g,
    isMember: g.memberships.some((m) => m.userId === userId),
    memberCount: g.memberships.length,
  }));

  res.json({ groups: formatted });
});

groupsRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    name: z.string().min(2).max(80),
    description: z.string().min(2).max(300),
    topic: z.string().default('General'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group payload' });
    return;
  }

  const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  const group = await prisma.group.create({
    data: {
      name: parsed.data.name.trim(),
      description: parsed.data.description.trim(),
      topic: parsed.data.topic.trim(),
      inviteCode,
      creatorId: userId,
      memberships: {
        create: { userId, role: 'OWNER' },
      },
    },
    include: {
      memberships: {
        include: {
          user: {
            select: {
              id: true,
              email: true,
              profile: { select: { name: true, rewardPoints: true } },
            },
          },
        },
      },
      challenges: true,
    },
  });

  res.status(201).json({ group });
});

groupsRouter.post('/join', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({
    groupId: z.string().optional(),
    inviteCode: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.groupId && !parsed.data.inviteCode)) {
    res.status(400).json({ error: 'Provide groupId or inviteCode' });
    return;
  }

  const group = await prisma.group.findFirst({
    where: parsed.data.groupId
      ? { id: parsed.data.groupId }
      : { inviteCode: parsed.data.inviteCode?.trim().toUpperCase() },
  });

  if (!group) {
    res.status(404).json({ error: 'Study group not found' });
    return;
  }

  await prisma.groupMembership.upsert({
    where: { groupId_userId: { groupId: group.id, userId } },
    create: { groupId: group.id, userId, role: 'MEMBER' },
    update: {},
  });

  res.json({ ok: true, groupId: group.id });
});

groupsRouter.post('/:id/leave', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const groupId = String(req.params.id);
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) {
    res.status(404).json({ error: 'Group not found' });
    return;
  }
  if (group.creatorId === userId) {
    res.status(400).json({ error: 'Group owner cannot leave without deleting the group.' });
    return;
  }
  await prisma.groupMembership.deleteMany({ where: { groupId, userId } });
  res.json({ ok: true });
});

groupsRouter.post('/:id/challenges', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const groupId = String(req.params.id);
  const membership = await prisma.groupMembership.findUnique({
    where: { groupId_userId: { groupId, userId } },
  });
  if (!membership) {
    res.status(403).json({ error: 'Join this group before creating challenges.' });
    return;
  }

  const schema = z.object({
    title: z.string().min(2),
    description: z.string().min(2),
    targetMinutes: z.number().int().min(30).max(2000).default(300),
    rewardPoints: z.number().int().min(20).max(500).default(150),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid group challenge payload' });
    return;
  }

  const challenge = await prisma.groupChallenge.create({
    data: {
      groupId,
      title: parsed.data.title,
      description: parsed.data.description,
      targetMinutes: parsed.data.targetMinutes,
      rewardPoints: parsed.data.rewardPoints,
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  res.status(201).json({ challenge });
});

// ---- Friend Connections (privacy-safe: exposes only public profile metrics) ----

groupsRouter.get('/friends', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const relations = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    include: {
      requester: {
        select: {
          id: true,
          email: true,
          profile: { select: { name: true, course: true, rewardPoints: true, streakDays: true } },
        },
      },
      addressee: {
        select: {
          id: true,
          email: true,
          profile: { select: { name: true, course: true, rewardPoints: true, streakDays: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const friends = relations
    .filter((r) => r.status === 'ACCEPTED')
    .map((r) => ({
      friendshipId: r.id,
      user: r.requesterId === userId ? r.addressee : r.requester,
    }));

  const incomingRequests = relations.filter(
    (r) => r.addresseeId === userId && r.status === 'PENDING'
  );
  const outgoingRequests = relations.filter(
    (r) => r.requesterId === userId && r.status === 'PENDING'
  );

  res.json({ friends, incomingRequests, outgoingRequests });
});

groupsRouter.post('/friends/request', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const schema = z.object({ email: z.string().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid friend email required' });
    return;
  }

  const target = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase().trim() },
    include: { profile: true },
  });
  if (!target) {
    res.status(404).json({ error: 'No student account found with that email.' });
    return;
  }
  if (target.id === userId) {
    res.status(400).json({ error: 'You cannot add yourself as a friend.' });
    return;
  }

  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: userId, addresseeId: target.id },
        { requesterId: target.id, addresseeId: userId },
      ],
    },
  });
  if (existing) {
    res.status(409).json({ error: `Friend request already exists (${existing.status}).` });
    return;
  }

  const friendship = await prisma.friendship.create({
    data: { requesterId: userId, addresseeId: target.id, status: 'PENDING' },
  });

  await createNotification({
    userId: target.id,
    type: 'GROUP',
    title: 'New Friend Request',
    message: 'A student sent you an accountability friend request.',
    link: '/groups',
  });

  res.status(201).json({ friendship });
});

groupsRouter.post('/friends/:id/respond', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.userId;
  const friendshipId = String(req.params.id);
  const schema = z.object({ action: z.enum(['ACCEPTED', 'DECLINED']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid response action' });
    return;
  }

  const rel = await prisma.friendship.findFirst({
    where: { id: friendshipId, addresseeId: userId, status: 'PENDING' },
  });
  if (!rel) {
    res.status(404).json({ error: 'Pending friend request not found' });
    return;
  }

  const updated = await prisma.friendship.update({
    where: { id: friendshipId },
    data: { status: parsed.data.action },
  });

  res.json({ friendship: updated });
});
