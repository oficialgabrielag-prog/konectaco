export type TypingPresenceEntryState = 'typing' | 'expired';

export interface TypingPresenceEntryPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: TypingPresenceEntryState;
  conversationId?: string;
  userId?: string;
  expiresAtMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: TypingPresenceEntryState;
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
