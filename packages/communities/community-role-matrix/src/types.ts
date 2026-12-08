export type CommunityMemberPolicyState = 'permitted' | 'denied_role' | 'denied_suspended';

export interface CommunityMemberPolicyPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: CommunityMemberPolicyState;
  communityId?: string;
  actorRole?: string;
  targetAction?: string;
  isSuspended?: boolean;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: CommunityMemberPolicyState;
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
