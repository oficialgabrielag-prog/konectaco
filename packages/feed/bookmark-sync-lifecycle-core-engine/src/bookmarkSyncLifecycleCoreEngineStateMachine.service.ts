import type { SavedFeedEntryState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly SavedFeedEntryState[] = ["saved","organized","removed"] as const;

export function canTransitionSavedFeedEntry(
  from: SavedFeedEntryState,
  to: SavedFeedEntryState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'organized' && to === 'removed');
}

export function transitionSavedFeedEntryState(
  from: SavedFeedEntryState,
  to: SavedFeedEntryState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionSavedFeedEntry(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
