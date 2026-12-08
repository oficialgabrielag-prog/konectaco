import type { ModerationAppealTicketState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ModerationAppealTicketState[] = ["pending","within_sla","overdue","decided"] as const;

export function canTransitionModerationAppealTicket(
  from: ModerationAppealTicketState,
  to: ModerationAppealTicketState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'within_sla' && to === 'decided');
}

export function transitionModerationAppealTicketState(
  from: ModerationAppealTicketState,
  to: ModerationAppealTicketState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionModerationAppealTicket(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
