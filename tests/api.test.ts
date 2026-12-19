import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/src/app';

const app = createApp();

describe('Focus Unlock REST API, Security & End-to-End Integration', () => {
  it('returns health check ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('blocks unauthenticated access to private routes and uploaded evidence files', async () => {
    const dash = await request(app).get('/api/dashboard');
    expect(dash.status).toBe(401);

    const fileRes = await request(app).get('/uploads/demo-ml-cleaning-summary.txt');
    expect(fileRes.status).toBe(401);
  });

  it('enforces evidence verification before completing tasks, supports edit/duplicate, and isolates users', async () => {
    const loginRes = await request(app).post('/api/auth/demo-login');
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.token as string;

    // Creating a task directly as completed is rejected
    const badCreate = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Cheat Complete',
        status: 'completed',
        deadline: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(badCreate.status).toBe(400);

    // Valid task creation
    const createRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Vitest E2E Task',
        subjectName: 'Software Testing',
        category: 'programming',
        priority: 'medium',
        difficulty: 'easy',
        estimatedMinutes: 30,
        deadline: new Date(Date.now() + 86400000).toISOString(),
        evaluationCriteria: 'vitest integration assertion',
      });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.task.id as string;

    // Trying to mark completed without verified evidence -> 403
    const prematureComplete = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'completed' });
    expect(prematureComplete.status).toBe(403);

    // Edit task
    const editRes = await request(app)
      .put(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Vitest E2E Task Edited' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.task.title).toBe('Vitest E2E Task Edited');

    // Duplicate task
    const dupRes = await request(app)
      .post(`/api/tasks/${taskId}/duplicate`)
      .set('Authorization', `Bearer ${token}`);
    expect(dupRes.status).toBe(201);
    const dupId = dupRes.body.task.id as string;

    // Cross-user isolation check as Diya
    const diyaLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'diya@focusunlock.edu', password: 'FocusDemo123!' });
    expect(diyaLogin.status).toBe(200);
    const diyaToken = diyaLogin.body.token as string;

    const crossDelete = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${diyaToken}`);
    expect(crossDelete.status).toBe(404);

    // Cross-user private evidence file access blocked (demo-ml-cleaning-summary.txt belongs to Aarav)
    const crossFile = await request(app)
      .get('/uploads/demo-ml-cleaning-summary.txt')
      .set('Authorization', `Bearer ${diyaToken}`);
    expect(crossFile.status).toBe(403);

    // Owner CAN access their own uploaded evidence file
    const ownerFile = await request(app)
      .get('/uploads/demo-ml-cleaning-summary.txt')
      .set('Authorization', `Bearer ${token}`);
    expect(ownerFile.status).toBe(200);

    // Upload evidence via multipart, verify, and check idempotent re-eval points
    const uploadRes = await request(app)
      .post('/api/evidence/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('taskId', taskId)
      .field('description', 'Completed automated test suite')
      .attach(
        'files',
        Buffer.from('This submission demonstrates a passing vitest integration assertion test run with full coverage details.'),
        'vitest-proof.txt'
      );
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.evidences[0].status).toBe('VERIFIED');
    const evId = uploadRes.body.evidences[0].id as string;

    const ptsAfterFirst = (
      await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)
    ).body.user.profile.rewardPoints as number;

    // Re-evaluate must NOT award duplicate points
    const reEval = await request(app)
      .post(`/api/evidence/${evId}/evaluate`)
      .set('Authorization', `Bearer ${token}`);
    expect(reEval.status).toBe(200);

    const ptsAfterReEval = (
      await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)
    ).body.user.profile.rewardPoints as number;
    expect(ptsAfterReEval).toBe(ptsAfterFirst);

    // Cleanup created tasks
    await request(app).delete(`/api/tasks/${dupId}`).set('Authorization', `Bearer ${token}`);
    await request(app).delete(`/api/tasks/${taskId}`).set('Authorization', `Bearer ${token}`);
  });

  it('prevents planner block overlaps and exposes integration contract', async () => {
    const loginRes = await request(app).post('/api/auth/demo-login');
    const token = loginRes.body.token as string;
    const dk = '2099-01-15';

    const b1 = await request(app)
      .post('/api/planner/blocks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Block A',
        dateKey: dk,
        startTime: '10:00',
        endTime: '11:00',
        plannedMinutes: 60,
      });
    expect(b1.status).toBe(201);

    const overlap = await request(app)
      .post('/api/planner/blocks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Block B Conflict',
        dateKey: dk,
        startTime: '10:30',
        endTime: '11:30',
        plannedMinutes: 60,
      });
    expect(overlap.status).toBe(409);

    // Updating an existing block into an overlapping range must also fail (409)
    const b2 = await request(app)
      .post('/api/planner/blocks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Block C Non-Overlap',
        dateKey: dk,
        startTime: '12:00',
        endTime: '13:00',
        plannedMinutes: 60,
      });
    expect(b2.status).toBe(201);

    const badPatch = await request(app)
      .patch(`/api/planner/blocks/${b2.body.block.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startTime: '10:30', endTime: '11:30' });
    expect(badPatch.status).toBe(409);

    await request(app)
      .delete(`/api/planner/blocks/${b2.body.block.id}`)
      .set('Authorization', `Bearer ${token}`);

    await request(app)
      .delete(`/api/planner/blocks/${b1.body.block.id}`)
      .set('Authorization', `Bearer ${token}`);

    // Groups listing must not expose other members' email addresses publicly
    const groupsRes = await request(app)
      .get('/api/groups')
      .set('Authorization', `Bearer ${token}`);
    expect(groupsRes.status).toBe(200);
    for (const g of groupsRes.body.groups as Array<{ memberships: Array<{ user: Record<string, unknown> }> }>) {
      for (const m of g.memberships) {
        expect(m.user.email).toBeUndefined();
      }
    }

    const contractRes = await request(app)
      .get('/api/restrictions/integration-contract')
      .set('Authorization', `Bearer ${token}`);
    expect(contractRes.status).toBe(200);
    expect(contractRes.body.schemaVersion).toBe('1.0');
    expect(typeof contractRes.body.policySnapshot.remainingEntertainmentMinutes).toBe('number');
  });

  it('deduplicates notifications and does not count abandoned focus sessions', async () => {
    const loginRes = await request(app).post('/api/auth/demo-login');
    const token = loginRes.body.token as string;

    const beforeStats = (
      await request(app).get('/api/focus/sessions').set('Authorization', `Bearer ${token}`)
    ).body.stats;

    const abandoned = await request(app)
      .post('/api/focus/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'POMODORO', plannedMinutes: 25, actualMinutes: 10, completed: false });
    expect(abandoned.status).toBe(201);
    expect(abandoned.body.session.actualMinutes).toBe(0);
    expect(abandoned.body.session.completed).toBe(false);

    const afterStats = (
      await request(app).get('/api/focus/sessions').set('Authorization', `Bearer ${token}`)
    ).body.stats;
    expect(afterStats.totalMinutes).toBe(beforeStats.totalMinutes);

    // Sync reminders twice -> second run should create 0 duplicates
    await request(app).post('/api/notifications/sync-reminders').set('Authorization', `Bearer ${token}`);
    const sync2 = await request(app)
      .post('/api/notifications/sync-reminders')
      .set('Authorization', `Bearer ${token}`);
    expect(sync2.status).toBe(200);
    expect(sync2.body.created).toBe(0);
  });
});
