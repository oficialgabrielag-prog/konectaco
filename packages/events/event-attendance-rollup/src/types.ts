export type EventAttendanceSnapshotState = 'open' | 'near_capacity' | 'full' | 'closed';

export interface EventAttendanceSnapshotPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: EventAttendanceSnapshotState;
  eventId?: string;
  capacity?: number;
  confirmedCount?: number;
  waitlistCount?: number;
  checkedInCount?: number;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: EventAttendanceSnapshotState;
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
