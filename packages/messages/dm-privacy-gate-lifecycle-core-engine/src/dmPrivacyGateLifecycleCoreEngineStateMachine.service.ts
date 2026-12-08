import type { DmEligibilityCheckState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly DmEligibilityCheckState[] = ["open","request_folder","blocked"] as const;

export function canTransitionDmEligibilityCheck(
  from: DmEligibilityCheckState,
  to: DmEligibilityCheckState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'request_folder' && to === 'blocked');
}

export function transitionDmEligibilityCheckState(
  from: DmEligibilityCheckState,
  to: DmEligibilityCheckState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionDmEligibilityCheck(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
