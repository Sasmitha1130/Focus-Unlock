import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { prisma } from '../src/lib/prisma.js';
import { env } from '../src/config/env.js';
import { recomputeUserProgress } from '../src/services/progressHelper.js';

async function main() {
  const existingDemo = await prisma.user.findUnique({
    where: { email: 'aarav@focusunlock.edu' },
  });

  if (existingDemo) {
    console.log('Demo seed already exists. Skipping duplicate seed.');
    return;
  }

  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }

  // Create sample demo artifact files on disk
  const sampleNotesPath = path.join(env.uploadDir, 'demo-ml-cleaning-summary.txt');
  fs.writeFileSync(
    sampleNotesPath,
    'ML-402 Student Dropout Dataset Preprocessing Summary\n- Handled 142 missing values\n- One-hot encoded categorical columns\n- Stratified 80/20 split verified.'
  );
  const sampleSqlPath = path.join(env.uploadDir, 'demo-dbms-bcnf-draft.txt');
  fs.writeFileSync(
    sampleSqlPath,
    'DB-312 BCNF Decomposition Draft\nTables: Users, Orders, OrderItems, Products\nPending final foreign key constraints.'
  );

  const demoPasswordHash = await bcrypt.hash('FocusDemo123!', 10);

  // 1. Demo Student: Aarav Sharma
  const aarav = await prisma.user.create({
    data: {
      email: 'aarav@focusunlock.edu',
      passwordHash: demoPasswordHash,
      role: 'STUDENT',
      profile: {
        create: {
          name: 'Aarav Sharma',
          college: 'Vignan Institute of Technology',
          course: 'B.Tech Computer Science',
          semester: 'Semester 5',
          academicGoals: 'Maintain 9.0+ CGPA and finish DSA + ML capstone on schedule',
          subjectsJson: JSON.stringify([
            'Algorithms',
            'Operating Systems',
            'DBMS',
            'Machine Learning',
            'Computer Networks',
          ]),
          typicalStudyHours: 4.5,
          preferredSchedule: 'Morning & Evening Deep Blocks',
          dailyTarget: 75,
          focusDuration: 25,
          dailyEntertainmentAllowance: 60,
          distractionCategoriesJson: JSON.stringify([
            'Social Media',
            'Short Videos',
            'Streaming',
          ]),
          accountabilityPartner: 'diya@focusunlock.edu',
          onboardingCompleted: true,
          rewardPoints: 1240,
          streakDays: 6,
          level: 5,
          reviewReliabilityScore: 92,
        },
      },
    },
  });

  // 2. Demo Peer Reviewer / Mentor: Diya Nair
  const diya = await prisma.user.create({
    data: {
      email: 'diya@focusunlock.edu',
      passwordHash: demoPasswordHash,
      role: 'TEACHER',
      profile: {
        create: {
          name: 'Diya Nair',
          college: 'Vignan Institute of Technology',
          course: 'CSE Honors & Peer Mentor',
          semester: 'Semester 7',
          academicGoals: 'Mentor study circle peers and review lab submissions',
          subjectsJson: JSON.stringify(['Algorithms', 'DBMS', 'Distributed Systems']),
          onboardingCompleted: true,
          rewardPoints: 1620,
          streakDays: 11,
          level: 6,
          reviewReliabilityScore: 98,
        },
      },
    },
  });

  // Subjects
  const subjects = await Promise.all([
    prisma.subject.create({ data: { userId: aarav.id, name: 'Algorithms', code: 'CS-301', color: 'purple', targetHoursPerWeek: 6 } }),
    prisma.subject.create({ data: { userId: aarav.id, name: 'Operating Systems', code: 'OS-204', color: 'gold', targetHoursPerWeek: 4 } }),
    prisma.subject.create({ data: { userId: aarav.id, name: 'DBMS', code: 'DB-312', color: 'green', targetHoursPerWeek: 4 } }),
    prisma.subject.create({ data: { userId: aarav.id, name: 'Machine Learning', code: 'ML-402', color: 'blue', targetHoursPerWeek: 5 } }),
    prisma.subject.create({ data: { userId: aarav.id, name: 'Computer Networks', code: 'CN-305', color: 'purple', targetHoursPerWeek: 3.5 } }),
  ]);

  const now = Date.now();
  const hoursFromNow = (h: number) => new Date(now + h * 60 * 60 * 1000);

  // Tasks across all 7 categories
  const task1 = await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[0].id,
      subjectName: 'Algorithms',
      code: 'CS-301',
      title: 'Implement Dijkstra & Bellman-Ford Lab',
      description: 'Complete shortest-path benchmarks on sparse graphs and export runtime comparison plots.',
      category: 'programming',
      priority: 'high',
      difficulty: 'hard',
      estimatedMinutes: 60,
      deadline: hoursFromNow(5),
      status: 'in_progress',
      progress: 65,
      requiredEvidence: 'Source code + runtime comparison screenshot',
      evaluationCriteria: 'Both algorithms run cleanly and output benchmark table',
      rewardPoints: 45,
      subtasks: {
        create: [
          { title: 'Implement priority queue Dijkstra', completed: true, sortOrder: 0 },
          { title: 'Implement Bellman-Ford negative cycle check', completed: true, sortOrder: 1 },
          { title: 'Export benchmark chart PNG', completed: false, sortOrder: 2 },
        ],
      },
    },
  });

  const task2 = await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[1].id,
      subjectName: 'Operating Systems',
      code: 'OS-204',
      title: 'CPU Scheduling Simulator Lab Record',
      description: 'Compare Round Robin vs SJF turnaround times across 4 arrival workloads.',
      category: 'lab_record',
      priority: 'high',
      difficulty: 'medium',
      estimatedMinutes: 45,
      deadline: hoursFromNow(-12), // overdue
      status: 'todo',
      progress: 25,
      requiredEvidence: 'Lab record PDF with Gantt charts & observation table',
      evaluationCriteria: 'All 4 workloads calculated accurately',
      rewardPoints: 40,
      subtasks: {
        create: [
          { title: 'Compute FCFS & SJF metrics', completed: true, sortOrder: 0 },
          { title: 'Plot Round Robin q=2 Gantt chart', completed: false, sortOrder: 1 },
        ],
      },
    },
  });

  const task3 = await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[2].id,
      subjectName: 'DBMS',
      code: 'DB-312',
      title: 'Normalize E-Commerce Schema to BCNF',
      description: 'Identify transitive dependencies and write SQL migration scripts.',
      category: 'written_assignment',
      priority: 'medium',
      difficulty: 'medium',
      estimatedMinutes: 45,
      deadline: hoursFromNow(18),
      status: 'in_review',
      progress: 90,
      requiredEvidence: 'SQL DDL file or ER diagram PDF',
      evaluationCriteria: 'Zero transitive dependencies remaining; valid foreign keys',
      rewardPoints: 35,
    },
  });

  const task4 = await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[3].id,
      subjectName: 'Machine Learning',
      code: 'ML-402',
      title: 'Clean & Split Student Dropout Dataset',
      description: 'Handle missing values, encode features, and verify stratified 80/20 split.',
      category: 'project',
      priority: 'medium',
      difficulty: 'medium',
      estimatedMinutes: 50,
      deadline: hoursFromNow(8),
      status: 'completed',
      progress: 100,
      requiredEvidence: 'Preprocessing summary notes or notebook export',
      evaluationCriteria: 'Missing value strategy + split ratio documented',
      rewardPoints: 40,
    },
  });

  const task5 = await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[4].id,
      subjectName: 'Computer Networks',
      code: 'CN-305',
      title: 'Read RFC 9293 TCP Handshake Notes',
      description: 'Summarize SYN, SYN-ACK, ACK sequence numbering and flow control.',
      category: 'reading',
      priority: 'low',
      difficulty: 'easy',
      estimatedMinutes: 30,
      deadline: hoursFromNow(40),
      status: 'completed',
      progress: 100,
      requiredEvidence: 'Short reading summary note',
      evaluationCriteria: 'Covers 3-way handshake and window scaling',
      rewardPoints: 25,
    },
  });

  await prisma.task.create({
    data: {
      userId: aarav.id,
      subjectId: subjects[0].id,
      subjectName: 'Algorithms',
      code: 'CS-399',
      title: 'Dynamic Programming Midterm Revision',
      description: 'Solve 6 classic DP problems (Knapsack, LIS, Edit Distance) under timed conditions.',
      category: 'exam_prep',
      priority: 'high',
      difficulty: 'hard',
      estimatedMinutes: 60,
      deadline: hoursFromNow(50),
      status: 'todo',
      progress: 10,
      requiredEvidence: 'Handwritten solution sheets or practice log',
      evaluationCriteria: 'At least 5/6 problems solved with recurrence relations',
      rewardPoints: 50,
    },
  });

  // Evidences + clearly labelled DEMO VerificationResults
  const ev1 = await prisma.taskEvidence.create({
    data: {
      taskId: task4.id,
      userId: aarav.id,
      fileName: 'demo-ml-cleaning-summary.txt',
      fileUrl: '/uploads/demo-ml-cleaning-summary.txt',
      mimeType: 'text/plain',
      fileSize: 162,
      description: 'Completed missing value imputation and verified stratified 80/20 split.',
      submissionNumber: 1,
      status: 'VERIFIED',
      verificationResult: {
        create: {
          mode: 'DEMO',
          status: 'VERIFIED',
          score: 95,
          feedback:
            '[Demo Sample Verification] Dataset preprocessing summary covers missing values, encoding, and split verification.',
          missingRequirementsJson: JSON.stringify([]),
          suggestionsJson: JSON.stringify([
            'Upload real files or configure OPENAI_API_KEY in .env for live AI inspection.',
          ]),
        },
      },
    },
  });

  await prisma.taskEvidence.create({
    data: {
      taskId: task5.id,
      userId: aarav.id,
      fileName: 'demo-ml-cleaning-summary.txt',
      fileUrl: '/uploads/demo-ml-cleaning-summary.txt',
      mimeType: 'text/plain',
      fileSize: 162,
      description: 'Completed RFC 9293 reading notes on 3-way handshake and window scaling.',
      submissionNumber: 1,
      status: 'VERIFIED',
      verificationResult: {
        create: {
          mode: 'DEMO',
          status: 'VERIFIED',
          score: 91,
          feedback: '[Demo Sample Verification] Reading notes satisfy criteria.',
          missingRequirementsJson: JSON.stringify([]),
          suggestionsJson: JSON.stringify([]),
        },
      },
    },
  });

  const ev3 = await prisma.taskEvidence.create({
    data: {
      taskId: task3.id,
      userId: aarav.id,
      fileName: 'demo-dbms-bcnf-draft.txt',
      fileUrl: '/uploads/demo-dbms-bcnf-draft.txt',
      mimeType: 'text/plain',
      fileSize: 120,
      description: 'Partial BCNF table breakdown draft awaiting peer review.',
      submissionNumber: 1,
      status: 'PARTIALLY_VERIFIED',
      verificationResult: {
        create: {
          mode: 'DEMO',
          status: 'PARTIALLY_VERIFIED',
          score: 70,
          feedback:
            '[Demo Sample Verification] Table decomposition looks right, but final foreign-key SQL statements are pending.',
          missingRequirementsJson: JSON.stringify(['Final SQL foreign key constraints']),
          suggestionsJson: JSON.stringify(['Add final CREATE TABLE constraints and resubmit.']),
        },
      },
    },
  });

  // Peer review request from Aarav -> Diya, plus one incoming for Aarav to see
  await prisma.reviewRequest.create({
    data: {
      evidenceId: ev3.id,
      requesterId: aarav.id,
      reviewerId: diya.id,
      status: 'AWAITING_REVIEW',
      note: 'Hi Diya, could you check my BCNF foreign key structure?',
    },
  });

  // Create a sample task & evidence from Diya asking Aarav for peer review
  const diyaTask = await prisma.task.create({
    data: {
      userId: diya.id,
      subjectName: 'Distributed Systems',
      code: 'DS-401',
      title: 'Raft Consensus Sequence Notes',
      description: 'Diagram leader election and log replication edge cases.',
      category: 'written_assignment',
      priority: 'medium',
      difficulty: 'medium',
      estimatedMinutes: 40,
      deadline: hoursFromNow(24),
      status: 'in_review',
      progress: 90,
      requiredEvidence: 'Sequence summary notes',
      evaluationCriteria: 'Covers term increment and split vote handling',
    },
  });

  const diyaEv = await prisma.taskEvidence.create({
    data: {
      taskId: diyaTask.id,
      userId: diya.id,
      fileName: 'demo-dbms-bcnf-draft.txt',
      fileUrl: '/uploads/demo-dbms-bcnf-draft.txt',
      mimeType: 'text/plain',
      fileSize: 120,
      description: 'Draft notes on Raft leader election and split vote timeout randomization.',
      status: 'MANUAL_REVIEW_REQUIRED',
    },
  });

  await prisma.reviewRequest.create({
    data: {
      evidenceId: diyaEv.id,
      requesterId: diya.id,
      reviewerId: aarav.id,
      status: 'AWAITING_REVIEW',
      note: 'Hey Aarav, quick peer sanity check on my Raft election notes?',
    },
  });

  // Study Schedule for Today
  const todayKey = new Date().toISOString().slice(0, 10);
  await prisma.studySchedule.createMany({
    data: [
      {
        userId: aarav.id,
        taskId: task1.id,
        title: 'CS-301: Dijkstra & Bellman-Ford Benchmarks',
        subjectName: 'Algorithms',
        dateKey: todayKey,
        startTime: '09:00',
        endTime: '10:00',
        blockType: 'study',
        plannedMinutes: 60,
        actualMinutes: 55,
        completed: true,
        isAiGenerated: true,
      },
      {
        userId: aarav.id,
        title: 'Recharge Break',
        subjectName: 'Rest',
        dateKey: todayKey,
        startTime: '10:00',
        endTime: '10:15',
        blockType: 'break',
        plannedMinutes: 15,
        actualMinutes: 15,
        completed: true,
        isAiGenerated: true,
      },
      {
        userId: aarav.id,
        taskId: task2.id,
        title: 'OS-204: CPU Scheduling Simulator',
        subjectName: 'Operating Systems',
        dateKey: todayKey,
        startTime: '16:00',
        endTime: '16:45',
        blockType: 'study',
        plannedMinutes: 45,
        actualMinutes: 0,
        completed: false,
        isAiGenerated: true,
      },
      {
        userId: aarav.id,
        title: 'Earned Entertainment Window',
        subjectName: 'Focus Unlock',
        dateKey: todayKey,
        startTime: '19:30',
        endTime: '20:30',
        blockType: 'unlock_window',
        plannedMinutes: 60,
        actualMinutes: 0,
        completed: false,
        isAiGenerated: true,
      },
    ],
  });

  // Focus Sessions
  await prisma.focusSession.createMany({
    data: [
      {
        userId: aarav.id,
        taskId: task4.id,
        mode: 'POMODORO',
        plannedMinutes: 25,
        actualMinutes: 25,
        completed: true,
        startedAt: new Date(now - 4 * 3600 * 1000),
        endedAt: new Date(now - 3.5 * 3600 * 1000),
      },
      {
        userId: aarav.id,
        taskId: task1.id,
        mode: 'CUSTOM',
        plannedMinutes: 50,
        actualMinutes: 50,
        completed: true,
        startedAt: new Date(now - 2 * 3600 * 1000),
        endedAt: new Date(now - 1.1 * 3600 * 1000),
      },
    ],
  });

  // Daily & Weekly Challenges
  await prisma.challenge.createMany({
    data: [
      {
        userId: aarav.id,
        title: '6-Day Study Streak',
        description: 'Maintain active study sessions 6 days in a row',
        period: 'DAILY',
        targetSteps: 6,
        completedSteps: 6,
        rewardPoints: 50,
        claimed: false,
        dateKey: todayKey,
      },
      {
        userId: aarav.id,
        title: 'Verify 2 Tasks with Evidence',
        description: 'Upload and verify 2 academic submissions today',
        period: 'DAILY',
        targetSteps: 2,
        completedSteps: 2,
        rewardPoints: 75,
        claimed: false,
        dateKey: todayKey,
      },
      {
        userId: aarav.id,
        title: 'Weekly Deep Work Sprint (180m)',
        description: 'Log 180 focused minutes this week',
        period: 'WEEKLY',
        targetSteps: 180,
        completedSteps: 75,
        rewardPoints: 150,
        claimed: false,
        dateKey: todayKey,
      },
    ],
  });

  // Achievements
  const achs = await Promise.all([
    prisma.achievement.create({
      data: {
        key: 'first_verified',
        title: 'Proof Builder',
        description: 'Verify your first assignment with uploaded evidence',
        icon: 'check',
        targetValue: 1,
        rewardPoints: 50,
      },
    }),
    prisma.achievement.create({
      data: {
        key: 'streak_5',
        title: 'Consistent Scholar',
        description: 'Reach a 5-day consecutive productivity streak',
        icon: 'flame',
        targetValue: 5,
        rewardPoints: 100,
      },
    }),
    prisma.achievement.create({
      data: {
        key: 'deep_focus_10',
        title: 'Deep Work Architect',
        description: 'Complete 10 distraction-free focus timer blocks',
        icon: 'timer',
        targetValue: 10,
        rewardPoints: 150,
      },
    }),
  ]);

  await prisma.userAchievement.createMany({
    data: [
      { userId: aarav.id, achievementId: achs[0].id, progress: 1, unlockedAt: new Date() },
      { userId: aarav.id, achievementId: achs[1].id, progress: 5, unlockedAt: new Date() },
      { userId: aarav.id, achievementId: achs[2].id, progress: 2, unlockedAt: null },
    ],
  });

  // Groups
  const group1 = await prisma.group.create({
    data: {
      name: 'CSE Sem-5 Accountability Circle',
      description: 'Daily DSA, OS, and DBMS sprint group for staying ahead of deadlines.',
      topic: 'Algorithms & Systems',
      inviteCode: 'CSE505',
      creatorId: diya.id,
      memberships: {
        create: [
          { userId: diya.id, role: 'OWNER' },
          { userId: aarav.id, role: 'MEMBER' },
        ],
      },
      challenges: {
        create: [
          {
            title: 'Finals Focus Sprint Week',
            description: 'Complete 300 combined focus minutes before Sunday evening.',
            targetMinutes: 300,
            rewardPoints: 150,
            endsAt: hoursFromNow(96),
          },
        ],
      },
    },
  });

  await prisma.group.create({
    data: {
      name: 'ML Capstone Builders',
      description: 'Share dataset preprocessing milestones and weekly experiment logs.',
      topic: 'Machine Learning',
      inviteCode: 'ML2026',
      creatorId: aarav.id,
      memberships: {
        create: [{ userId: aarav.id, role: 'OWNER' }],
      },
    },
  });

  // Restrictions & Bypass Attempts
  await prisma.restrictionSetting.create({
    data: {
      userId: aarav.id,
      blockedDomainsJson: JSON.stringify([
        'youtube.com',
        'instagram.com',
        'reddit.com',
        'netflix.com',
      ]),
      blockedCategoriesJson: JSON.stringify([
        'Social Media',
        'Short Videos',
        'Streaming',
        'Gaming',
      ]),
      scheduleStart: '08:00',
      scheduleEnd: '21:00',
      strictMode: true,
      emergencyPassesPerWeek: 2,
      emergencyDurationMins: 10,
    },
  });

  await prisma.bypassAttempt.create({
    data: {
      userId: aarav.id,
      target: 'youtube.com',
      source: 'WEB_SIMULATION',
      reason: 'Simulated distraction check while daily target was incomplete',
      wasEmergencyAccess: false,
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: aarav.id,
        type: 'DEADLINE',
        title: 'Overdue Task Reminder',
        message: 'OS-204 CPU Scheduling Simulator Lab Record is past due. Complete & verify to boost your unlock score.',
        link: '/tasks',
      },
      {
        userId: aarav.id,
        type: 'REVIEW',
        title: 'Peer Review Requested',
        message: 'Diya Nair requested your peer review on DS-401 Raft Consensus Sequence Notes.',
        link: '/evidence',
      },
      {
        userId: aarav.id,
        type: 'EVIDENCE',
        title: 'ML-402 Evidence Verified (Demo)',
        message: 'Your dataset preprocessing summary passed simulated verification with 95/100.',
        link: '/evidence',
        isRead: true,
      },
    ],
  });

  // Initial Reward Transaction
  await prisma.rewardTransaction.create({
    data: {
      userId: aarav.id,
      sourceType: 'TASK_VERIFIED',
      sourceId: ev1.taskId,
      pointsDelta: 40,
      reason: 'Verified ML-402: Clean & Split Student Dropout Dataset',
    },
  });

  // Compute initial progress snapshot
  await recomputeUserProgress(aarav.id);

  console.log('Seeded Focus Unlock demo data successfully! Group:', group1.inviteCode);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
