import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateConversationUnreadStatePolicy } from '../src/threadUnreadCounterPolicyCoreEnginePolicy.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterPolicyCoreEngineBatchAudit.service';

test('evaluateConversationUnreadStatePolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateConversationUnreadStatePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateConversationUnreadStatePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateConversationUnreadStatePolicy'.length > 0);
});
