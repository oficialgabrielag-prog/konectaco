import type { ChatAttachmentMetaState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ChatAttachmentMetaState[] = ["allowed","rejected_type","rejected_size"] as const;

export function canTransitionChatAttachmentMeta(
  from: ChatAttachmentMetaState,
  to: ChatAttachmentMetaState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'rejected_type' && to === 'rejected_size');
}

export function transitionChatAttachmentMetaState(
  from: ChatAttachmentMetaState,
  to: ChatAttachmentMetaState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionChatAttachmentMeta(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
