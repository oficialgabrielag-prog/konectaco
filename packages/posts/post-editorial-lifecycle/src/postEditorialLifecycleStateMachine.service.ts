import type { PostLifecycleRecordState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly PostLifecycleRecordState[] = ["draft","scheduled","published","under_review","archived"] as const;

export function canTransitionPostLifecycleRecord(
  from: PostLifecycleRecordState,
  to: PostLifecycleRecordState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'scheduled' && to === 'archived');
}

export function transitionPostLifecycleRecordState(
  from: PostLifecycleRecordState,
  to: PostLifecycleRecordState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionPostLifecycleRecord(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
