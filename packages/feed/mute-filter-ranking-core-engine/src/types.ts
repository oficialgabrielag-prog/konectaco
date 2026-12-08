export type FeedMuteRuleState = 'active' | 'expired' | 'disabled';

export interface FeedMuteRulePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: FeedMuteRuleState;
  ownerId?: string;
  mutedKeyword?: boolean;
  mutedUserId?: boolean;
  expiresAtMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: FeedMuteRuleState;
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
