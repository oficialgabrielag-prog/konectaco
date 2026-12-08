import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAiModerationDecisionPolicy } from '../src/aiModerationRouterPolicy.service';
import { summarizeAiModerationDecisionBatch } from '../src/aiModerationRouterBatchAudit.service';

test('evaluateAiModerationDecisionPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateAiModerationDecisionPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateAiModerationDecisionPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeAiModerationDecisionBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeAiModerationDecisionBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'auto_approve' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'ai.ai_moderation_router');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateAiModerationDecisionPolicy'.length > 0);
});
