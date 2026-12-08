export type ReelSyncJobState = 'queued' | 'processing' | 'completed' | 'failed';

export interface ReelSyncJobPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ReelSyncJobState;
  jobId?: string;
  reelId?: string;
  offsetMs?: number;
  priority?: number;
  attempts?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ReelSyncJobState;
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
