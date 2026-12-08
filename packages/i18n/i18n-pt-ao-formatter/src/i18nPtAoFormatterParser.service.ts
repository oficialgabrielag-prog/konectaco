import type { LocaleMessageSpecPayload, ModuleExecutionDecision } from './types';

export function parseLocaleMessageSpec(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: LocaleMessageSpecPayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: LocaleMessageSpecPayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'formatted' : 'fallback_pt'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'formatted' : 'fallback_pt',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
