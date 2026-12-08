export type DmEligibilityCheckState = 'open' | 'request_folder' | 'blocked';

export interface DmEligibilityCheckPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: DmEligibilityCheckState;
  senderId?: string;
  recipientPolicy?: string;
  isBlocked?: boolean;
  shareCommunity?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: DmEligibilityCheckState;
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
