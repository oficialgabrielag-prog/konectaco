import type { CallSessionStateState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly CallSessionStateState[] = ["initiating","ringing","connected","reconnecting","ended","missed"] as const;

export function canTransitionCallSessionState(
  from: CallSessionStateState,
  to: CallSessionStateState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'ringing' && to === 'missed');
}

export function transitionCallSessionStateState(
  from: CallSessionStateState,
  to: CallSessionStateState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionCallSessionState(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
