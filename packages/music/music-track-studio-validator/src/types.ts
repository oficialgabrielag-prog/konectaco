export type MusicTrackMetadataState = 'uploaded' | 'verified' | 'published' | 'muted';

export interface MusicTrackMetadataPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: MusicTrackMetadataState;
  trackId?: string;
  title?: string;
  artistName?: string;
  durationSec?: number;
  bpm?: number;
  audioUrl?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: MusicTrackMetadataState;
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
