export type ModerationCaseWorkflowState = 'reported' | 'triaged' | 'action_applied' | 'appealed' | 'resolved' | 'dismissed';

export interface ModerationCaseWorkflowPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ModerationCaseWorkflowState;
  caseId?: string;
  targetUserId?: string;
  severity?: string;
  strikeCount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ModerationCaseWorkflowState;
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
