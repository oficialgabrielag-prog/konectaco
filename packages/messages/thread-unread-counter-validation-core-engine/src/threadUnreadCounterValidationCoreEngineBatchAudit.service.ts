import type { ConversationUnreadStatePayload, BatchEvaluationSummary, ModuleExecutionDecision } from './types';

export function summarizeConversationUnreadStateBatch(
  items: ConversationUnreadStatePayload[],
  evaluator?: (item: ConversationUnreadStatePayload) => ModuleExecutionDecision
): BatchEvaluationSummary {
  if (!Array.isArray(items)) {
    throw new Error('Lista de registos inválida para auditoria em lote.');
  }

  let acceptedCount = 0;
  let rejectedCount = 0;
  let scoreTotal = 0;

  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) {
      rejectedCount++;
      continue;
    }
    if (evaluator) {
      const decision = evaluator(item);
      if (decision.allowed) acceptedCount++;
      else rejectedCount++;
      scoreTotal += decision.score;
    } else {
      const ok = Boolean(item.actorId?.trim()) && Number.isFinite(item.createdAtMs);
      if (ok) {
        acceptedCount++;
        scoreTotal += item.status === 'unread' ? 100 : 80;
      } else {
        rejectedCount++;
      }
    }
  }

  const totalProcessed = acceptedCount + rejectedCount;
  return {
    moduleKey: 'messages.thread_unread_counter_validation_core_engine',
    totalProcessed,
    acceptedCount,
    rejectedCount,
    averageScore: totalProcessed > 0 ? Number((scoreTotal / totalProcessed).toFixed(2)) : 0
  };
}
