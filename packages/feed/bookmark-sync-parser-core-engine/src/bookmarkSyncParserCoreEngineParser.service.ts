import type { SavedFeedEntryPayload, ModuleExecutionDecision } from './types';

export function parseSavedFeedEntry(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: SavedFeedEntryPayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: SavedFeedEntryPayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'saved' : 'removed'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'saved' : 'removed',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
