import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateConversationUnreadStateMetrics } from '../src/threadUnreadCounterRollupCoreEngineRollup.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterRollupCoreEngineBatchAudit.service';

test('aggregateConversationUnreadStateMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateConversationUnreadStateMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateConversationUnreadStateMetrics([]).allowed, false);
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateConversationUnreadStateMetrics'.length > 0);
});
