export type SocialAccessContextState = 'allowed' | 'restricted_followers' | 'blocked_denied';

export interface SocialAccessContextPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: SocialAccessContextState;
  viewerId?: string;
  ownerId?: string;
  isBlocked?: boolean;
  isFollower?: boolean;
  visibility?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: SocialAccessContextState;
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
