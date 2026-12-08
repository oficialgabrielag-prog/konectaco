export type LogRedactionSampleState = 'raw' | 'sanitized' | 'redacted';

export interface LogRedactionSamplePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: LogRedactionSampleState;
  rawPayload?: string;
  redactedKeysCount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: LogRedactionSampleState;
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
