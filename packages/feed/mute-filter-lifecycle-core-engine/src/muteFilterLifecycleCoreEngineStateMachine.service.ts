import type { FeedMuteRuleState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly FeedMuteRuleState[] = ["active","expired","disabled"] as const;

export function canTransitionFeedMuteRule(
  from: FeedMuteRuleState,
  to: FeedMuteRuleState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'expired' && to === 'disabled');
}

export function transitionFeedMuteRuleState(
  from: FeedMuteRuleState,
  to: FeedMuteRuleState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionFeedMuteRule(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
