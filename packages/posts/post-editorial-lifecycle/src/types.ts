export type PostLifecycleRecordState = 'draft' | 'scheduled' | 'published' | 'under_review' | 'archived';

export interface PostLifecycleRecordPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: PostLifecycleRecordState;
  postId?: string;
  authorId?: string;
  currentState?: string;
  visibility?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: PostLifecycleRecordState;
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
