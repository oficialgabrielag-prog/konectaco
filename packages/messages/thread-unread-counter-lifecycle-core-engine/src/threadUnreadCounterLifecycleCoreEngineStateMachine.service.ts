import type { ConversationUnreadStateState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ConversationUnreadStateState[] = ["unread","clear","muted_unread"] as const;

export function canTransitionConversationUnreadState(
  from: ConversationUnreadStateState,
  to: ConversationUnreadStateState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'clear' && to === 'muted_unread');
}

export function transitionConversationUnreadStateState(
  from: ConversationUnreadStateState,
  to: ConversationUnreadStateState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionConversationUnreadState(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
