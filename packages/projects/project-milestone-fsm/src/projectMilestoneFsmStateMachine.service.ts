import type { ProjectMilestoneItemState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ProjectMilestoneItemState[] = ["proposed","in_progress","submitted","approved","reopened"] as const;

export function canTransitionProjectMilestoneItem(
  from: ProjectMilestoneItemState,
  to: ProjectMilestoneItemState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'in_progress' && to === 'reopened');
}

export function transitionProjectMilestoneItemState(
  from: ProjectMilestoneItemState,
  to: ProjectMilestoneItemState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionProjectMilestoneItem(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
