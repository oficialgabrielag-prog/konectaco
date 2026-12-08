import type { ProfileCompletenessInputPayload, ModuleExecutionDecision } from './types';

export function aggregateProfileCompletenessInputMetrics(samples: ProfileCompletenessInputPayload[]): ModuleExecutionDecision {
  const valid = samples.filter((s) => Boolean(s?.id) && Number.isFinite(s?.createdAtMs));
  const score = valid.length === 0 ? 0 : Math.min(100, valid.length * 10);
  const latest = valid.reduce((max, cur) => Math.max(max, cur.createdAtMs), 0);

  return {
    allowed: valid.length > 0,
    state: valid.length > 0 ? 'incomplete' : 'complete',
    score,
    reasons: valid.length > 0 ? [] : ['Sem amostras válidas para consolidação.'],
    normalizedAtMs: latest
  };
}
