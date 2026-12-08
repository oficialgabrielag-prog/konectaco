import type { MessageReceiptStateState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly MessageReceiptStateState[] = ["queued","sent","delivered","read","deleted"] as const;

export function canTransitionMessageReceiptState(
  from: MessageReceiptStateState,
  to: MessageReceiptStateState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'sent' && to === 'deleted');
}

export function transitionMessageReceiptStateState(
  from: MessageReceiptStateState,
  to: MessageReceiptStateState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionMessageReceiptState(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
