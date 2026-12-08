export type ContentTextSampleState = 'clean' | 'flagged_review' | 'high_severity';

export interface ContentTextSamplePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ContentTextSampleState;
  text?: string;
  matchedTermsCount?: number;
  severityScore?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ContentTextSampleState;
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
