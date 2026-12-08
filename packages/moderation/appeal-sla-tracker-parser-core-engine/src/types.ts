export type ModerationAppealTicketState = 'pending' | 'within_sla' | 'overdue' | 'decided';

export interface ModerationAppealTicketPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ModerationAppealTicketState;
  appealId?: string;
  submittedAtMs?: number;
  slaHours?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ModerationAppealTicketState;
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
