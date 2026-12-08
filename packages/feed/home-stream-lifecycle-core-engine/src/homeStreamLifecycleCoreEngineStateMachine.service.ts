import type { HomeFeedEntryState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly HomeFeedEntryState[] = ["queued","ranked","rendered","hidden"] as const;

export function canTransitionHomeFeedEntry(
  from: HomeFeedEntryState,
  to: HomeFeedEntryState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'ranked' && to === 'hidden');
}

export function transitionHomeFeedEntryState(
  from: HomeFeedEntryState,
  to: HomeFeedEntryState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionHomeFeedEntry(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
