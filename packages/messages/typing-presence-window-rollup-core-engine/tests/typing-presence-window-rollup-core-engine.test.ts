import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateTypingPresenceEntryMetrics } from '../src/typingPresenceWindowRollupCoreEngineRollup.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowRollupCoreEngineBatchAudit.service';

test('aggregateTypingPresenceEntryMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateTypingPresenceEntryMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateTypingPresenceEntryMetrics([]).allowed, false);
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateTypingPresenceEntryMetrics'.length > 0);
});
