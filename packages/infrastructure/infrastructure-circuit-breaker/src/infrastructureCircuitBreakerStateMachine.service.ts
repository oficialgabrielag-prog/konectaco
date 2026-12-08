import type { CircuitBreakerStateState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly CircuitBreakerStateState[] = ["closed","open","half_open"] as const;

export function canTransitionCircuitBreakerState(
  from: CircuitBreakerStateState,
  to: CircuitBreakerStateState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'open' && to === 'half_open');
}

export function transitionCircuitBreakerStateState(
  from: CircuitBreakerStateState,
  to: CircuitBreakerStateState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionCircuitBreakerState(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
