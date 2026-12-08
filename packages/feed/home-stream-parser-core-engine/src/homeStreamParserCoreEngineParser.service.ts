import type { HomeFeedEntryPayload, ModuleExecutionDecision } from './types';

export function parseHomeFeedEntry(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: HomeFeedEntryPayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: HomeFeedEntryPayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'queued' : 'hidden'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'queued' : 'hidden',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
