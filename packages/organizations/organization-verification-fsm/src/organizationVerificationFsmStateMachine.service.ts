import type { OrgVerificationWorkflowState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly OrgVerificationWorkflowState[] = ["unverified","payment_pending","verification_pending","verified","rejected"] as const;

export function canTransitionOrgVerificationWorkflow(
  from: OrgVerificationWorkflowState,
  to: OrgVerificationWorkflowState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'payment_pending' && to === 'rejected');
}

export function transitionOrgVerificationWorkflowState(
  from: OrgVerificationWorkflowState,
  to: OrgVerificationWorkflowState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionOrgVerificationWorkflow(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
