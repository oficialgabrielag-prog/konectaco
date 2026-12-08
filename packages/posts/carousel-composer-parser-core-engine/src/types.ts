export type PostCarouselSlideState = 'draft' | 'ordered' | 'published';

export interface PostCarouselSlidePayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: PostCarouselSlideState;
  slideIndex?: number;
  cloudinaryId?: string;
  aspectRatio?: number;
  caption?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: PostCarouselSlideState;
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
