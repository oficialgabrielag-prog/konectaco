export type ModerationReportKeyState = 'opened' | 'duplicate_suppressed' | 'escalated';

export interface ModerationReportKeyPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ModerationReportKeyState;
  reporterId?: string;
  targetType?: string;
  targetId?: string;
  reasonCode?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ModerationReportKeyState;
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
