export type StoryWindowEntryState = 'active' | 'viewed' | 'expired' | 'archived';

export interface StoryWindowEntryPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: StoryWindowEntryState;
  storyId?: string;
  authorId?: string;
  expiresAtMs?: number;
  viewed?: boolean;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: StoryWindowEntryState;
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
