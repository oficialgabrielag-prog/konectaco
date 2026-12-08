import type { ModerationAppealTicketPayload, ModuleExecutionDecision } from './types';

export function evaluateModerationAppealTicketPolicy(
  context: Omit<ModerationAppealTicketPayload, 'isBlocked' | 'isSuspended' | 'role'> & {
    isBlocked?: boolean;
    isSuspended?: boolean;
    role?: string;
  }
): ModuleExecutionDecision {
  const reasons: string[] = [];
  if (!context?.actorId) reasons.push('Ator não autenticado.');
  if (context?.isBlocked) reasons.push('Acesso negado por bloqueio ativo.');
  if (context?.isSuspended) reasons.push('Conta temporariamente suspensa.');

  const allowed = reasons.length === 0;
  return {
    allowed,
    state: allowed ? 'pending' : 'decided',
    score: allowed ? 100 : 0,
    reasons,
    normalizedAtMs: Number.isFinite(context?.createdAtMs) ? Math.floor(context.createdAtMs) : Date.now()
  };
}
