export type WebhookEnvelopeState = 'accepted' | 'duplicate_ignored' | 'rejected_stale';

export interface WebhookEnvelopePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: WebhookEnvelopeState;
  eventId?: string;
  provider?: string;
  timestampSec?: number;
  signatureHex?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: WebhookEnvelopeState;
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
