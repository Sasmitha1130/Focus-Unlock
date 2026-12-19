import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import {
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(2).max(80),
  role: z.enum(['STUDENT', 'TEACHER']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const onboardingSchema = z.object({
  name: z.string().min(1).optional(),
  college: z.string().optional(),
  course: z.string().optional(),
  semester: z.string().optional(),
  academicGoals: z.string().optional(),
  subjects: z.array(z.string()).optional(),
  typicalStudyHours: z.number().min(1).max(16).optional(),
  preferredSchedule: z.string().optional(),
  dailyTarget: z.number().min(30).max(100).optional(),
  focusDuration: z.number().min(10).max(90).optional(),
  dailyEntertainmentAllowance: z.number().min(10).max(240).optional(),
  distractionCategories: z.array(z.string()).optional(),
  accountabilityPartner: z.string().optional(),
  skip: z.boolean().optional(),
});

async function initializeNewUserDefaults(userId: string, name: string) {
  const dateKey = new Date().toISOString().slice(0, 10);
  await prisma.restrictionSetting.create({
    data: { userId },
  });
  await prisma.challenge.createMany({
    data: [
      {
        userId,
        title: 'First Verified Task',
        description: 'Upload evidence and verify 1 study task today',
        period: 'DAILY',
        targetSteps: 1,
        completedSteps: 0,
        rewardPoints: 50,
        dateKey,
      },
      {
        userId,
        title: 'Deep Focus Starter',
        description: 'Complete 2 focus timer sessions',
        period: 'DAILY',
        targetSteps: 2,
        completedSteps: 0,
        rewardPoints: 60,
        dateKey,
      },
    ],
  });
  await prisma.notification.create({
    data: {
      userId,
      type: 'UNLOCK',
      title: `Welcome to Focus Unlock, ${name}!`,
      message:
        'Complete your onboarding and add your first academic task to start earning entertainment unlock progress.',
      link: '/tasks',
    },
  });
}

authRouter.post('/signup', async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup input' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      role: parsed.data.role ?? 'STUDENT',
      profile: {
        create: {
          name: parsed.data.name.trim(),
          onboardingCompleted: false,
        },
      },
    },
    include: { profile: true },
  });

  await initializeNewUserDefaults(user.id, parsed.data.name.trim());
  await recordAudit({
    userId: user.id,
    action: 'USER_SIGNUP',
    entityType: 'User',
    entityId: user.id,
  });

  const token = signAuthToken({ userId: user.id, email: user.email, role: user.role });
  setAuthCookie(res, token);

  res.status(201).json({
    token,
    user: { id: user.id, email: user.email, role: user.role, profile: user.profile },
  });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email },
    include: { profile: true },
  });

  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signAuthToken({ userId: user.id, email: user.email, role: user.role });
  setAuthCookie(res, token);

  await recordAudit({
    userId: user.id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
  });

  res.json({
    token,
    user: { id: user.id, email: user.email, role: user.role, profile: user.profile },
  });
});

authRouter.post('/demo-login', async (_req, res) => {
  const user = await prisma.user.findUnique({
    where: { email: 'aarav@focusunlock.edu' },
    include: { profile: true },
  });

  if (!user) {
    res.status(404).json({ error: 'Demo student account not seeded yet' });
    return;
  }

  const token = signAuthToken({ userId: user.id, email: user.email, role: user.role });
  setAuthCookie(res, token);

  res.json({
    token,
    user: { id: user.id, email: user.email, role: user.role, profile: user.profile },
  });
});

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.post('/forgot-password', async (req, res) => {
  const emailSchema = z.object({ email: z.string().email() });
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    res.json({
      message: 'If an account matches that email, a reset token has been generated.',
      demoResetToken: null,
    });
    return;
  }

  const resetToken = crypto.randomBytes(16).toString('hex');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetToken,
      resetExpires: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  res.json({
    message:
      'Password reset token generated (shown here for local demo convenience since SMTP is not configured).',
    demoResetToken: resetToken,
  });
});

authRouter.post('/reset-password', async (req, res) => {
  const schema = z.object({
    token: z.string().min(6),
    newPassword: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid reset token and new password (6+ chars) required' });
    return;
  }

  const user = await prisma.user.findFirst({
    where: {
      resetToken: parsed.data.token,
      resetExpires: { gt: new Date() },
    },
  });

  if (!user) {
    res.status(400).json({ error: 'Reset token is invalid or expired' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetToken: null,
      resetExpires: null,
    },
  });

  res.json({ ok: true, message: 'Password updated successfully' });
});

authRouter.get('/session', async (req, res) => {
  const bearer = req.headers.authorization;
  const tokenFromHeader =
    bearer && bearer.startsWith('Bearer ') ? bearer.slice(7) : undefined;
  const token = tokenFromHeader || (req.cookies?.fu_token as string | undefined);
  if (!token) {
    res.json({ user: null });
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as { userId: string };
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true, createdAt: true, profile: true },
    });
    res.json({ user: user || null });
  } catch {
    res.json({ user: null });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      profile: true,
    },
  });

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({ user });
});

authRouter.put('/onboarding', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid onboarding data' });
    return;
  }

  const d = parsed.data;
  const userId = req.user!.userId;

  const updated = await prisma.profile.update({
    where: { userId },
    data: {
      ...(d.name ? { name: d.name } : {}),
      ...(d.college !== undefined ? { college: d.college } : {}),
      ...(d.course !== undefined ? { course: d.course } : {}),
      ...(d.semester !== undefined ? { semester: d.semester } : {}),
      ...(d.academicGoals !== undefined ? { academicGoals: d.academicGoals } : {}),
      ...(d.subjects ? { subjectsJson: JSON.stringify(d.subjects) } : {}),
      ...(d.typicalStudyHours !== undefined ? { typicalStudyHours: d.typicalStudyHours } : {}),
      ...(d.preferredSchedule !== undefined ? { preferredSchedule: d.preferredSchedule } : {}),
      ...(d.dailyTarget !== undefined ? { dailyTarget: d.dailyTarget } : {}),
      ...(d.focusDuration !== undefined ? { focusDuration: d.focusDuration } : {}),
      ...(d.dailyEntertainmentAllowance !== undefined
        ? { dailyEntertainmentAllowance: d.dailyEntertainmentAllowance }
        : {}),
      ...(d.distractionCategories
        ? { distractionCategoriesJson: JSON.stringify(d.distractionCategories) }
        : {}),
      ...(d.accountabilityPartner !== undefined
        ? { accountabilityPartner: d.accountabilityPartner }
        : {}),
      onboardingCompleted: true,
    },
  });

  if (d.subjects && d.subjects.length > 0) {
    const existingCount = await prisma.subject.count({ where: { userId } });
    if (existingCount === 0) {
      await prisma.subject.createMany({
        data: d.subjects.slice(0, 6).map((name, i) => ({
          userId,
          name,
          code: `${name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'SUB'}-${101 + i}`,
          color: ['purple', 'blue', 'green', 'gold'][i % 4],
        })),
      });
    }
  }

  res.json({ profile: updated });
});

authRouter.put('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80).optional(),
    college: z.string().optional(),
    course: z.string().optional(),
    semester: z.string().optional(),
    academicGoals: z.string().optional(),
    typicalStudyHours: z.number().min(1).max(16).optional(),
    preferredSchedule: z.string().optional(),
    dailyTarget: z.number().min(30).max(100).optional(),
    focusDuration: z.number().min(10).max(90).optional(),
    dailyEntertainmentAllowance: z.number().min(10).max(240).optional(),
    accountabilityPartner: z.string().optional(),
    aiTone: z.string().optional(),
    themeMode: z.enum(['light', 'soft-contrast']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields' });
    return;
  }

  const profile = await prisma.profile.update({
    where: { userId: req.user!.userId },
    data: parsed.data,
  });

  res.json({ profile });
});

authRouter.put('/password', requireAuth, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Current password and new password (6+ chars) required' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    res.status(400).json({ error: 'Current password is incorrect' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  res.json({ ok: true, message: 'Password updated' });
});

if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uid = (req as AuthenticatedRequest).user?.userId || 'user';
    cb(null, `avatar-${uid}-${Date.now()}${ext}`);
  },
});

const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      cb(new Error('Profile picture must be a PNG, JPG, or WEBP image.'));
      return;
    }
    cb(null, true);
  },
});

authRouter.post(
  '/avatar',
  requireAuth,
  (req, res, next) => {
    avatarUpload.single('avatar')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Avatar upload failed' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select an image file.' });
      return;
    }
    const avatarUrl = `/uploads/${file.filename}`;
    const profile = await prisma.profile.update({
      where: { userId: req.user!.userId },
      data: { avatarUrl },
    });
    res.json({ profile, avatarUrl });
  }
);

authRouter.delete('/account', requireAuth, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    password: z.string().min(1),
    confirmText: z.literal('DELETE'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Password and confirmation text "DELETE" are required.' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  if (['aarav@focusunlock.edu', 'diya@focusunlock.edu'].includes(user.email)) {
    res.status(403).json({
      error: 'Shared demo accounts cannot be deleted. Create a personal account to test deletion.',
    });
    return;
  }

  if (!(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(400).json({ error: 'Incorrect password.' });
    return;
  }

  await prisma.user.delete({ where: { id: user.id } });
  clearAuthCookie(res);
  res.json({ ok: true, message: 'Account permanently deleted.' });
});
