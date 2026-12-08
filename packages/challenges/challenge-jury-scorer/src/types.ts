export type ChallengeEvaluationState = 'evaluated' | 'finalist' | 'ineligible';

export interface ChallengeEvaluationPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ChallengeEvaluationState;
  submissionId?: string;
  innovation?: string;
  feasibility?: string;
  socialImpact?: string;
  execution?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ChallengeEvaluationState;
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
