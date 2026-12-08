export type DigitalBookEntryState = 'draft' | 'cataloged' | 'published';

export interface DigitalBookEntryPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: DigitalBookEntryState;
  bookId?: string;
  title?: string;
  isbn?: boolean;
  pageCount?: number;
  pdfUrl?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: DigitalBookEntryState;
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
