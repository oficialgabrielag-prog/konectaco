export type PostMediaAttachmentState = 'pending' | 'validated' | 'rejected';

export interface PostMediaAttachmentPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: PostMediaAttachmentState;
  mediaUrl?: string;
  mimeType?: string;
  byteSize?: number;
  width?: number;
  height?: number;
  altText?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: PostMediaAttachmentState;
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
