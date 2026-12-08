import type { FollowingFeedSliceState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly FollowingFeedSliceState[] = ["fresh","catching_up","caught_up"] as const;

export function canTransitionFollowingFeedSlice(
  from: FollowingFeedSliceState,
  to: FollowingFeedSliceState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'catching_up' && to === 'caught_up');
}

export function transitionFollowingFeedSliceState(
  from: FollowingFeedSliceState,
  to: FollowingFeedSliceState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionFollowingFeedSlice(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
