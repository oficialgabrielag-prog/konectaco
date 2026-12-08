export type ReadingProgressMetricState = 'not_started' | 'reading' | 'completed';

export interface ReadingProgressMetricPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ReadingProgressMetricState;
  bookId?: string;
  userId?: string;
  currentPage?: number;
  totalPages?: number;
  minutesRead?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ReadingProgressMetricState;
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
