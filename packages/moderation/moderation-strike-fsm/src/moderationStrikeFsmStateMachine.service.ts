import type { ModerationCaseWorkflowState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ModerationCaseWorkflowState[] = ["reported","triaged","action_applied","appealed","resolved","dismissed"] as const;

export function canTransitionModerationCaseWorkflow(
  from: ModerationCaseWorkflowState,
  to: ModerationCaseWorkflowState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'triaged' && to === 'dismissed');
}

export function transitionModerationCaseWorkflowState(
  from: ModerationCaseWorkflowState,
  to: ModerationCaseWorkflowState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionModerationCaseWorkflow(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
