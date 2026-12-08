import type { StrikePenaltyInputState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly StrikePenaltyInputState[] = ["warning","temp_mute","suspended"] as const;

export function canTransitionStrikePenaltyInput(
  from: StrikePenaltyInputState,
  to: StrikePenaltyInputState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'temp_mute' && to === 'suspended');
}

export function transitionStrikePenaltyInputState(
  from: StrikePenaltyInputState,
  to: StrikePenaltyInputState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionStrikePenaltyInput(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
