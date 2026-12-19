import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { requireAuth, type AuthenticatedRequest } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { tasksRouter } from './routes/tasks.js';
import { evidenceRouter } from './routes/evidence.js';
import { plannerRouter } from './routes/planner.js';
import { focusRouter } from './routes/focus.js';
import { assistantRouter } from './routes/assistant.js';
import { dashboardRouter } from './routes/dashboard.js';
import { rewardsRouter } from './routes/rewards.js';
import { groupsRouter } from './routes/groups.js';
import { reviewsRouter } from './routes/reviews.js';
import { restrictionsRouter } from './routes/restrictions.js';
import { analyticsRouter } from './routes/analytics.js';
import { notificationsRouter } from './routes/notifications.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }

  // Protected file serving: prevents unauthorized access to private evidence files.
  app.get('/uploads/:filename', requireAuth, async (req: AuthenticatedRequest, res) => {
    const rawName = path.basename(String(req.params.filename));
    const filePath = path.join(env.uploadDir, rawName);
    const resolvedUploadDir = path.resolve(env.uploadDir);
    const resolvedFilePath = path.resolve(filePath);

    if (!resolvedFilePath.startsWith(resolvedUploadDir + path.sep)) {
      res.status(400).json({ error: 'Invalid file path' });
      return;
    }

    if (!fs.existsSync(resolvedFilePath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Profile avatars are accessible to authenticated workspace members.
    if (rawName.startsWith('avatar-')) {
      res.sendFile(resolvedFilePath);
      return;
    }

    const userId = req.user!.userId;
    const fileUrl = `/uploads/${rawName}`;

    // Verify the authenticated user owns this evidence OR is assigned as a reviewer.
    const evidence = await prisma.taskEvidence.findFirst({
      where: {
        fileUrl,
        OR: [
          { userId },
          { reviewRequests: { some: { reviewerId: userId } } },
        ],
      },
    });

    if (!evidence) {
      res.status(403).json({ error: 'You do not have permission to view this file' });
      return;
    }

    res.sendFile(resolvedFilePath);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'focus-unlock-api' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/evidence', evidenceRouter);
  app.use('/api/planner', plannerRouter);
  app.use('/api/focus', focusRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/rewards', rewardsRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/restrictions', restrictionsRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/notifications', notificationsRouter);

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled API Error:', err);
      res.status(500).json({ error: err.message || 'Internal server error' });
    }
  );

  return app;
}
