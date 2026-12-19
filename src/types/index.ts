export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';

export type TaskPriority = 'high' | 'medium' | 'low';

export type EvidenceStatus =
  | 'not_submitted'
  | 'pending_review'
  | 'verified'
  | 'needs_revision';

export interface StudentTask {
  id: string;
  code: string;
  title: string;
  description: string;
  subject: string;
  subjectColor: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string; // YYYY-MM-DD
  dueLabel: string;
  isOverdue?: boolean;
  progress: number; // 0-100
  estimatedMinutes: number;
  evidenceStatus: EvidenceStatus;
  evidenceNote?: string;
}

export interface DeadlineItem {
  id: string;
  title: string;
  course: string;
  dueDay: number; // day-of-week index or calendar date label
  dateLabel: string;
  timeLabel: string;
  urgency: 'urgent' | 'upcoming' | 'normal';
  type: 'quiz' | 'lab' | 'assignment' | 'exam';
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  rewardPoints: number;
  completedSteps: number;
  totalSteps: number;
  claimed: boolean;
}

export interface WeeklyProductivityPoint {
  day: string;
  focusHours: number;
  tasksDone: number;
  goalMet: boolean;
}

export interface StudyPeer {
  id: string;
  name: string;
  initials: string;
  major: string;
  points: number;
  online: boolean;
  avatarBg: string;
}

export interface StudentProfile {
  name: string;
  firstName: string;
  major: string;
  semester: string;
  streakDays: number;
}
