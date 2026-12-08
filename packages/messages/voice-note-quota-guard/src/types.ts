export type VoiceMessageQuotaState = 'within_quota' | 'throttled' | 'rejected';

export interface VoiceMessageQuotaPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: VoiceMessageQuotaState;
  userId?: string;
  conversationId?: string;
  durationSec?: number;
  byteSize?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: VoiceMessageQuotaState;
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
