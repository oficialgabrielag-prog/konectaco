export type HomeFeedEntryState = 'queued' | 'ranked' | 'rendered' | 'hidden';

export interface HomeFeedEntryPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: HomeFeedEntryState;
  postId?: string;
  authorId?: string;
  recencyMin?: string;
  engagement?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: HomeFeedEntryState;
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
