export type PlanEntitlementContextState = 'entitled' | 'quota_exceeded' | 'plan_expired';

export interface PlanEntitlementContextPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: PlanEntitlementContextState;
  planTier?: string;
  activeUntilMs?: number;
  requestedQuota?: string;
  isSuspended?: boolean;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: PlanEntitlementContextState;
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
