import type { ConversationUnreadStatePayload, ModuleExecutionDecision } from './types';

export function scoreConversationUnreadState(
  input: ConversationUnreadStatePayload,
  weightBoost = 1
): ModuleExecutionDecision {
  if (!input?.id || !Number.isFinite(input.createdAtMs)) {
    throw new Error('Entrada inválida para cálculo de pontuação.');
  }
  const safeWeight = Number.isFinite(weightBoost) ? Math.max(0.1, Math.min(3, weightBoost)) : 1;
  let numericSignal = 0;
  for (const val of Object.values(input)) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val !== input.createdAtMs) {
      numericSignal += Math.min(40, val);
    }
    if (typeof val === 'boolean' && val) {
      numericSignal += 15;
    }
  }
  const normalized = Math.max(0, Math.min(100, Math.round(numericSignal * safeWeight)));
  const resolvedState = normalized >= 60 ? 'unread' : normalized >= 25 ? 'clear' : 'muted_unread';

  return {
    allowed: normalized > 0,
    state: resolvedState,
    score: normalized,
    reasons: normalized > 0 ? [] : ['Sinal insuficiente para classificação positiva.'],
    normalizedAtMs: Math.floor(input.createdAtMs)
  };
}
