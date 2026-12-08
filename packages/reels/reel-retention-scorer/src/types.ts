export type ReelPlaybackSampleState = 'sampled' | 'high_retention' | 'low_retention';

export interface ReelPlaybackSamplePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ReelPlaybackSampleState;
  reelId?: string;
  durationMs?: number;
  watchedMs?: number;
  completedLoops?: string;
  shares?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ReelPlaybackSampleState;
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
