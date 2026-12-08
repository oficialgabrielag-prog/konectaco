import type { ConversationUnreadStatePayload, ModuleExecutionDecision } from './types';

export function parseConversationUnreadState(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: ConversationUnreadStatePayload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: ConversationUnreadStatePayload = {
    id: `${actorId || 'anon'}_${Math.floor(nowMs)}`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? 'unread' : 'muted_unread'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? 'unread' : 'muted_unread',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
