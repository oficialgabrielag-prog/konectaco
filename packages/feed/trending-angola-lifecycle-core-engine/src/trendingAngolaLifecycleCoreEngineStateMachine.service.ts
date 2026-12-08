import type { TrendingTopicWindowState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly TrendingTopicWindowState[] = ["rising","peaking","cooling"] as const;

export function canTransitionTrendingTopicWindow(
  from: TrendingTopicWindowState,
  to: TrendingTopicWindowState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'peaking' && to === 'cooling');
}

export function transitionTrendingTopicWindowState(
  from: TrendingTopicWindowState,
  to: TrendingTopicWindowState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionTrendingTopicWindow(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
