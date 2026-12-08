import type { ModerationReportKeyState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ModerationReportKeyState[] = ["opened","duplicate_suppressed","escalated"] as const;

export function canTransitionModerationReportKey(
  from: ModerationReportKeyState,
  to: ModerationReportKeyState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'duplicate_suppressed' && to === 'escalated');
}

export function transitionModerationReportKeyState(
  from: ModerationReportKeyState,
  to: ModerationReportKeyState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionModerationReportKey(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
