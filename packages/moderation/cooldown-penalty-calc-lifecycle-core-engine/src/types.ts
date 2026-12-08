export type StrikePenaltyInputState = 'warning' | 'temp_mute' | 'suspended';

export interface StrikePenaltyInputPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: StrikePenaltyInputState;
  priorStrikes?: string;
  severityLevel?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: StrikePenaltyInputState;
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
