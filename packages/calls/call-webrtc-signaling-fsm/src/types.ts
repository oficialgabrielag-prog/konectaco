export type CallSessionStateState = 'initiating' | 'ringing' | 'connected' | 'reconnecting' | 'ended' | 'missed';

export interface CallSessionStatePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: CallSessionStateState;
  callId?: string;
  callerId?: string;
  calleeId?: string;
  mediaKind?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: CallSessionStateState;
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
