export type OrgVerificationWorkflowState = 'unverified' | 'payment_pending' | 'verification_pending' | 'verified' | 'rejected';

export interface OrgVerificationWorkflowPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: OrgVerificationWorkflowState;
  organizationId?: string;
  nif?: string;
  paymentConfirmed?: string;
  diditDecision?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: OrgVerificationWorkflowState;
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
