/**
 * Integration boundaries for future Focus Unlock milestones.
 * Currently all integrations are disconnected (local demo mode only).
 */

export interface IntegrationModuleStatus {
  id: 'ai_verification' | 'backend_api' | 'browser_extension' | 'android_companion';
  name: string;
  description: string;
  status: 'planned' | 'not_connected';
  targetMilestone: string;
}

export const FUTURE_INTEGRATIONS: IntegrationModuleStatus[] = [
  {
    id: 'ai_verification',
    name: 'AI Evidence Verification Engine',
    description:
      'Will evaluate uploaded study notes, code diffs, and quiz screenshots before unlocking entertainment time.',
    status: 'not_connected',
    targetMilestone: 'Milestone 3',
  },
  {
    id: 'backend_api',
    name: 'Cloud Auth & Database Sync',
    description:
      'REST/GraphQL persistence for student profiles, coursework history, and study group leaderboards.',
    status: 'not_connected',
    targetMilestone: 'Milestone 2',
  },
  {
    id: 'browser_extension',
    name: 'Chrome / Edge Focus Extension',
    description:
      'Will enforce distraction-site gating only when connected and authorized by the user.',
    status: 'planned',
    targetMilestone: 'Milestone 4',
  },
  {
    id: 'android_companion',
    name: 'Android Companion App',
    description:
      'Mobile screen-time sync and reward unlock pass handoff across student devices.',
    status: 'planned',
    targetMilestone: 'Milestone 5',
  },
];
