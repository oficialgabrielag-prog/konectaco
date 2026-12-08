import type { ContentTextSampleState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ContentTextSampleState[] = ["clean","flagged_review","high_severity"] as const;

export function canTransitionContentTextSample(
  from: ContentTextSampleState,
  to: ContentTextSampleState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'flagged_review' && to === 'high_severity');
}

export function transitionContentTextSampleState(
  from: ContentTextSampleState,
  to: ContentTextSampleState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionContentTextSample(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
