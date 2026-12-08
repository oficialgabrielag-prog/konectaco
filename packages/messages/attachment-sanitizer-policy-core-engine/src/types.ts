export type ChatAttachmentMetaState = 'allowed' | 'rejected_type' | 'rejected_size';

export interface ChatAttachmentMetaPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ChatAttachmentMetaState;
  kind?: string;
  url?: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ChatAttachmentMetaState;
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
