export type AuthSessionClaimState = 'valid' | 'expired' | 'invalid_claims';

export interface AuthSessionClaimPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: AuthSessionClaimState;
  userId?: string;
  email?: string;
  role?: string;
  expiresAtSec?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: AuthSessionClaimState;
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
