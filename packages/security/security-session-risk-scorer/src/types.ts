export type SessionRiskSignalState = 'low_risk' | 'step_up_required' | 'high_risk_blocked';

export interface SessionRiskSignalPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: SessionRiskSignalState;
  userId?: string;
  failedAttempts?: number;
  newDevice?: string;
  reportedBurst?: number;
  verifiedAccount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: SessionRiskSignalState;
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
