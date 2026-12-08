export type ColorContrastPairState = 'passes_aaa' | 'passes_aa' | 'fails_contrast';

export interface ColorContrastPairPayload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ColorContrastPairState;
  foregroundHex?: string;
  backgroundHex?: string;
  largeText?: string;
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ColorContrastPairState;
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
