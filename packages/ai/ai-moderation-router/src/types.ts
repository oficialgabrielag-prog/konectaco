export type AiModerationDecisionState = 'auto_approve' | 'human_review' | 'auto_hold';

export interface AiModerationDecisionPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: AiModerationDecisionState;
  contentId?: string;
  toxicityScore?: number;
  spamScore?: number;
  confidence?: string;
  humanOverride?: boolean;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: AiModerationDecisionState;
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
