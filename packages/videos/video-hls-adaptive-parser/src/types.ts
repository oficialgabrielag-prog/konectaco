export type AdaptiveVideoVariantState = 'parsed' | 'selected_sd' | 'selected_hd';

export interface AdaptiveVideoVariantPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: AdaptiveVideoVariantState;
  manifestLine?: string;
  bandwidthKbps?: number;
  width?: number;
  height?: number;
  codec?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: AdaptiveVideoVariantState;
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
