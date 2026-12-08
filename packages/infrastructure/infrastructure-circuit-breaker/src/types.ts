export type CircuitBreakerStateState = 'closed' | 'open' | 'half_open';

export interface CircuitBreakerStatePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: CircuitBreakerStateState;
  serviceKey?: string;
  failureCount?: number;
  lastFailureMs?: number;
  cooldownMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: CircuitBreakerStateState;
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
