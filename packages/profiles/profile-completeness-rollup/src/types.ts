export type ProfileCompletenessInputState = 'incomplete' | 'basic' | 'complete';

export interface ProfileCompletenessInputPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ProfileCompletenessInputState;
  userId?: string;
  hasAvatar?: boolean;
  hasBio?: boolean;
  hasProvince?: boolean;
  skillsCount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ProfileCompletenessInputState;
  score: number;
  reasons: string[];
  normalizedAtMs: number;
}

export interface BatchEvaluationSummary {
  moduleKey: string;
  totalProcessed: number;
  acceptedCount: number;
  rejectedCount: number;
  averageScore: number;
}
