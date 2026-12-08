export type TimelinePostCandidateState = 'candidate' | 'scored' | 'promoted' | 'suppressed';

export interface TimelinePostCandidatePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: TimelinePostCandidateState;
  postId?: string;
  authorId?: string;
  ageMinutes?: number;
  affinityScore?: number;
  interactionCount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: TimelinePostCandidateState;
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
