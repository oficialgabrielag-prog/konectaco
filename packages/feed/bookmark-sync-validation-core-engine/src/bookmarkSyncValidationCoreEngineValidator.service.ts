import type { SavedFeedEntryPayload, ModuleExecutionDecision } from './types';

const ALLOWED_STATES = new Set<string>(["saved","organized","removed"]);

export function validateSavedFeedEntry(input: SavedFeedEntryPayload): ModuleExecutionDecision {
  const reasons: string[] = [];
  if (!input || typeof input.id !== 'string' || !input.id.trim()) {
    reasons.push('Identificador id é obrigatório.');
  }
  if (!input || typeof input.actorId !== 'string' || !input.actorId.trim()) {
    reasons.push('Identificador actorId é obrigatório.');
  }
  if (!Number.isFinite(input?.createdAtMs) || input.createdAtMs <= 0) {
    reasons.push('Marca temporal createdAtMs inválida.');
  }
  if (input?.status && !ALLOWED_STATES.has(input.status)) {
    reasons.push('Estado inicial não reconhecido.');
  }
  if ((input as unknown as Record<string, unknown>)['userId'] === undefined) {
    reasons.push('Campo obrigatório ausente: userId');
  }
  if ((input as unknown as Record<string, unknown>)['itemId'] === undefined) {
    reasons.push('Campo obrigatório ausente: itemId');
  }

  return {
    allowed: reasons.length === 0,
    state: reasons.length === 0 ? 'saved' : 'removed',
    score: reasons.length === 0 ? 100 : 0,
    reasons,
    normalizedAtMs: Number.isFinite(input?.createdAtMs) ? Math.floor(input.createdAtMs) : 0
  };
}
