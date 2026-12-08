import type { ContentTextSamplePayload, ModuleExecutionDecision } from './types';

export function parseContentTextSample(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: ContentTextSamplePayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: ContentTextSamplePayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'clean' : 'high_severity'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'clean' : 'high_severity',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
