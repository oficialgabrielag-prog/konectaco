export type LocaleMessageSpecState = 'formatted' | 'fallback_pt';

export interface LocaleMessageSpecPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: LocaleMessageSpecState;
  locale?: string;
  singular?: string;
  plural?: string;
  count?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: LocaleMessageSpecState;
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
