export type SavedFeedEntryState = 'saved' | 'organized' | 'removed';

export interface SavedFeedEntryPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: SavedFeedEntryState;
  userId?: string;
  itemId?: string;
  folderTag?: string;
  savedAtMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: SavedFeedEntryState;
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
