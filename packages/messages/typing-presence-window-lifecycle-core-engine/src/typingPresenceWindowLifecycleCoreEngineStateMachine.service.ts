import type { TypingPresenceEntryState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly TypingPresenceEntryState[] = ["typing","expired"] as const;

export function canTransitionTypingPresenceEntry(
  from: TypingPresenceEntryState,
  to: TypingPresenceEntryState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'expired' && to === 'expired');
}

export function transitionTypingPresenceEntryState(
  from: TypingPresenceEntryState,
  to: TypingPresenceEntryState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionTypingPresenceEntry(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
