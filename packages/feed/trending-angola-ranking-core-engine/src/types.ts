export type TrendingTopicWindowState = 'rising' | 'peaking' | 'cooling';

export interface TrendingTopicWindowPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: TrendingTopicWindowState;
  topicTag?: string;
  province?: string;
  velocity?: number;
  uniqueAuthors?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: TrendingTopicWindowState;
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
