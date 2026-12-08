import type { PostCarouselSlideState, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly PostCarouselSlideState[] = ["draft","ordered","published"] as const;

export function canTransitionPostCarouselSlide(
  from: PostCarouselSlideState,
  to: PostCarouselSlideState
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === 'ordered' && to === 'published');
}

export function transitionPostCarouselSlideState(
  from: PostCarouselSlideState,
  to: PostCarouselSlideState,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransitionPostCarouselSlide(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [`Transição inválida de ${from} para ${to}`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
