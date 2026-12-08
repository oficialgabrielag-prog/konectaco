export type ConversationUnreadStateState = 'unread' | 'clear' | 'muted_unread';

export interface ConversationUnreadStatePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ConversationUnreadStateState;
  conversationId?: string;
  lastReadAtMs?: number;
  incomingCount?: number;
  muted?: boolean;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ConversationUnreadStateState;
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
