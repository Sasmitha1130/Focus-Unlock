export interface ProgressTaskInput {
  id: string;
  title: string;
  status: string;
  progress: number;
  priority: string;
  difficulty: string;
  estimatedMinutes: number;
  latestEvidenceStatus: string | null;
}

export interface TaskWeightBreakdown {
  taskId: string;
  title: string;
  weight: number;
  verificationCredit: number;
  contributionPercent: number;
  eligibleReason: string;
}

export interface WeightedProgressResult {
  dailyTarget: number;
  weightedCompletion: number;
  rawCompletion: number;
  remainingProgress: number;
  isUnlocked: boolean;
  earnedEntertainmentMinutes: number;
  usedEntertainmentMinutes: number;
  remainingEntertainmentMinutes: number;
  restrictionStatus: 'RESTRICTED' | 'UNLOCKED';
  explanation: string;
  breakdown: TaskWeightBreakdown[];
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  low: 1.0,
  medium: 1.35,
  high: 1.75,
};

const DIFFICULTY_WEIGHTS: Record<string, number> = {
  easy: 1.0,
  medium: 1.4,
  hard: 1.9,
};

export function computeTaskWeight(
  task: Pick<ProgressTaskInput, 'priority' | 'difficulty' | 'estimatedMinutes'>
): number {
  const priorityW = PRIORITY_WEIGHTS[task.priority] ?? 1.2;
  const diffW = DIFFICULTY_WEIGHTS[task.difficulty] ?? 1.2;
  // Anti-gaming guard: tasks under 10 minutes receive sharply reduced weight.
  const effortFactor =
    task.estimatedMinutes < 10
      ? 0.25
      : Math.min(2.0, Math.max(0.5, task.estimatedMinutes / 45));

  return Number((priorityW * diffW * effortFactor).toFixed(2));
}

export function getVerificationCredit(
  status: string,
  latestEvidenceStatus: string | null
): { credit: number; reason: string } {
  if (latestEvidenceStatus === 'REJECTED') {
    return {
      credit: 0,
      reason: 'Rejected evidence contributes 0% until resubmitted',
    };
  }

  if (latestEvidenceStatus === 'MANUAL_REVIEW_REQUIRED') {
    return {
      credit: 0,
      reason: 'Awaiting manual peer/teacher review (0% verified credit yet)',
    };
  }

  if (latestEvidenceStatus === 'VERIFIED' && status === 'completed') {
    return {
      credit: 1,
      reason: 'Completed + Verified evidence (100% credit)',
    };
  }

  if (latestEvidenceStatus === 'VERIFIED') {
    return {
      credit: 0.75,
      reason: 'Verified evidence, task not marked completed yet (75% credit)',
    };
  }

  if (latestEvidenceStatus === 'PARTIALLY_VERIFIED') {
    return {
      credit: 0.5,
      reason: 'Partially verified evidence (50% credit)',
    };
  }

  if (status === 'completed') {
    return {
      credit: 0,
      reason: 'Marked completed without verified evidence (0% verified credit)',
    };
  }

  return {
    credit: 0,
    reason: 'In progress / awaiting verified evidence',
  };
}

export function calculateWeightedProductivity(params: {
  tasks: ProgressTaskInput[];
  dailyTarget: number;
  dailyAllowanceMinutes: number;
  focusMinutesToday: number;
  usedEntertainmentMinutes?: number;
}): WeightedProgressResult {
  const {
    tasks,
    dailyTarget,
    dailyAllowanceMinutes,
    focusMinutesToday,
    usedEntertainmentMinutes = 0,
  } = params;

  if (tasks.length === 0) {
    return {
      dailyTarget,
      weightedCompletion: 0,
      rawCompletion: 0,
      remainingProgress: dailyTarget,
      isUnlocked: false,
      earnedEntertainmentMinutes: 0,
      usedEntertainmentMinutes,
      remainingEntertainmentMinutes: 0,
      restrictionStatus: 'RESTRICTED',
      explanation:
        'Add and verify academic tasks to start earning entertainment unlock progress.',
      breakdown: [],
    };
  }

  let totalWeight = 0;
  let earnedWeight = 0;
  let rawSum = 0;

  const provisional = tasks.map((task) => {
    const weight = computeTaskWeight(task);
    const { credit, reason } = getVerificationCredit(
      task.status,
      task.latestEvidenceStatus
    );
    totalWeight += weight;
    earnedWeight += weight * credit;
    rawSum += Math.max(0, Math.min(100, task.progress));
    return {
      taskId: task.id,
      title: task.title,
      weight,
      verificationCredit: credit,
      eligibleReason: reason,
    };
  });

  const weightedCompletion =
    totalWeight > 0 ? Math.min(100, Math.round((earnedWeight / totalWeight) * 100)) : 0;
  const rawCompletion = Math.round(rawSum / tasks.length);
  const remainingProgress = Math.max(0, dailyTarget - weightedCompletion);
  const isUnlocked = weightedCompletion >= dailyTarget;

  // Earned minutes scale proportionally with verified completion and genuine focus sessions.
  const baseMinutes = Math.round((weightedCompletion / 100) * dailyAllowanceMinutes);
  const focusBonus = Math.min(20, Math.floor(focusMinutesToday / 45) * 5);
  const earnedEntertainmentMinutes = isUnlocked
    ? baseMinutes + focusBonus
    : Math.floor(baseMinutes * 0.4);

  const remainingEntertainmentMinutes = isUnlocked
    ? Math.max(0, earnedEntertainmentMinutes - usedEntertainmentMinutes)
    : 0;

  const breakdown: TaskWeightBreakdown[] = provisional.map((item) => ({
    ...item,
    contributionPercent:
      totalWeight > 0
        ? Math.round(((item.weight * item.verificationCredit) / totalWeight) * 100)
        : 0,
  }));

  const explanation = isUnlocked
    ? `Target met (${weightedCompletion}% verified >= ${dailyTarget}% target). You earned ${earnedEntertainmentMinutes}m today (${usedEntertainmentMinutes}m used, ${remainingEntertainmentMinutes}m remaining).`
    : `Weighted verified completion is ${weightedCompletion}% (${remainingProgress}% short of your ${dailyTarget}% target). Submit and verify task evidence to unlock break access.`;

  return {
    dailyTarget,
    weightedCompletion,
    rawCompletion,
    remainingProgress,
    isUnlocked,
    earnedEntertainmentMinutes,
    usedEntertainmentMinutes,
    remainingEntertainmentMinutes,
    restrictionStatus: isUnlocked ? 'UNLOCKED' : 'RESTRICTED',
    explanation,
    breakdown,
  };
}
