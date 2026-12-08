export type ProjectMilestoneItemState = 'proposed' | 'in_progress' | 'submitted' | 'approved' | 'reopened';

export interface ProjectMilestoneItemPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ProjectMilestoneItemState;
  projectId?: string;
  milestoneId?: string;
  ownerId?: string;
  dueEpochMs?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ProjectMilestoneItemState;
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
