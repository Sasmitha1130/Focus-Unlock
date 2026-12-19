import { describe, expect, it } from 'vitest';
import {
  calculateWeightedProductivity,
  computeTaskWeight,
  getVerificationCredit,
} from '../server/src/services/progressEngine';

describe('Weighted Productivity & Entertainment Unlock Engine', () => {
  it('gives 0% credit for completed tasks without verified evidence', () => {
    expect(getVerificationCredit('completed', null).credit).toBe(0);
  });

  it('gives 0% credit for rejected or manual-review-pending evidence', () => {
    expect(getVerificationCredit('completed', 'REJECTED').credit).toBe(0);
    expect(getVerificationCredit('in_review', 'MANUAL_REVIEW_REQUIRED').credit).toBe(0);
  });

  it('gives 100% credit for completed tasks with VERIFIED evidence', () => {
    expect(getVerificationCredit('completed', 'VERIFIED').credit).toBe(1);
  });

  it('applies anti-gaming guard to trivial tasks under 10 minutes', () => {
    const trivialWeight = computeTaskWeight({
      priority: 'high',
      difficulty: 'hard',
      estimatedMinutes: 5,
    });
    const realWeight = computeTaskWeight({
      priority: 'high',
      difficulty: 'hard',
      estimatedMinutes: 45,
    });
    expect(trivialWeight).toBeLessThan(realWeight * 0.35);
  });

  it('tracks earned, used, and remaining entertainment minutes accurately', () => {
    const locked = calculateWeightedProductivity({
      dailyTarget: 75,
      dailyAllowanceMinutes: 60,
      focusMinutesToday: 50,
      usedEntertainmentMinutes: 0,
      tasks: [
        {
          id: 't1',
          title: 'Verified Task',
          status: 'completed',
          progress: 100,
          priority: 'medium',
          difficulty: 'medium',
          estimatedMinutes: 45,
          latestEvidenceStatus: 'VERIFIED',
        },
        {
          id: 't2',
          title: 'Rejected Task',
          status: 'completed',
          progress: 100,
          priority: 'high',
          difficulty: 'hard',
          estimatedMinutes: 60,
          latestEvidenceStatus: 'REJECTED',
        },
      ],
    });
    expect(locked.isUnlocked).toBe(false);
    expect(locked.restrictionStatus).toBe('RESTRICTED');
    expect(locked.remainingEntertainmentMinutes).toBe(0);

    const unlocked = calculateWeightedProductivity({
      dailyTarget: 75,
      dailyAllowanceMinutes: 60,
      focusMinutesToday: 90,
      usedEntertainmentMinutes: 20,
      tasks: [
        {
          id: 't1',
          title: 'Verified Task 1',
          status: 'completed',
          progress: 100,
          priority: 'high',
          difficulty: 'medium',
          estimatedMinutes: 45,
          latestEvidenceStatus: 'VERIFIED',
        },
        {
          id: 't2',
          title: 'Verified Task 2',
          status: 'completed',
          progress: 100,
          priority: 'medium',
          difficulty: 'medium',
          estimatedMinutes: 45,
          latestEvidenceStatus: 'VERIFIED',
        },
      ],
    });
    expect(unlocked.isUnlocked).toBe(true);
    expect(unlocked.restrictionStatus).toBe('UNLOCKED');
    expect(unlocked.usedEntertainmentMinutes).toBe(20);
    expect(unlocked.remainingEntertainmentMinutes).toBe(
      unlocked.earnedEntertainmentMinutes - 20
    );
  });
});
