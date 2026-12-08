export type MessageReceiptStateState = 'queued' | 'sent' | 'delivered' | 'read' | 'deleted';

export interface MessageReceiptStatePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: MessageReceiptStateState;
  messageId?: number;
  conversationId?: string;
  senderId?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: MessageReceiptStateState;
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
