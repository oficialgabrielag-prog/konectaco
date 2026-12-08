import type { SocialAccessContextPayload, ModuleExecutionDecision } from './types';

export function evaluateSocialAccessContextPolicy(
  context: SocialAccessContextPayload & { isBlocked?: boolean; isSuspended?: boolean; role?: string }
): ModuleExecutionDecision {
  const reasons: string[] = [];
  if (!context?.actorId) reasons.push('Ator não autenticado.');
  if (context?.isBlocked) reasons.push('Acesso negado por bloqueio ativo.');
  if (context?.isSuspended) reasons.push('Conta temporariamente suspensa.');

  const allowed = reasons.length === 0;
  return {
    allowed,
    state: allowed ? 'allowed' : 'blocked_denied',
    score: allowed ? 100 : 0,
    reasons,
    normalizedAtMs: Number.isFinite(context?.createdAtMs) ? Math.floor(context.createdAtMs) : Date.now()
  };
}
