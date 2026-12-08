import type { AdaptiveVideoVariantPayload, ModuleExecutionDecision } from './types';

export function parseAdaptiveVideoVariant(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: AdaptiveVideoVariantPayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: AdaptiveVideoVariantPayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'parsed' : 'selected_hd'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'parsed' : 'selected_hd',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
