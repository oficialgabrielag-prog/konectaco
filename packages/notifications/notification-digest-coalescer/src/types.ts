export type NotificationBurstItemState = 'coalesced' | 'ready_dispatch' | 'suppressed';

export interface NotificationBurstItemPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: NotificationBurstItemState;
  recipientId?: string;
  groupKey?: string;
  timestampMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: NotificationBurstItemState;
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
