export type FollowingFeedSliceState = 'fresh' | 'catching_up' | 'caught_up';

export interface FollowingFeedSlicePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: FollowingFeedSliceState;
  viewerId?: string;
  authorId?: string;
  unreadCount?: number;
  lastSeenMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: FollowingFeedSliceState;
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
