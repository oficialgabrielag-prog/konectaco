import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateHomeFeedEntryMetrics } from '../src/homeStreamRollupCoreEngineRollup.service';
import { summarizeHomeFeedEntryBatch } from '../src/homeStreamRollupCoreEngineBatchAudit.service';

test('aggregateHomeFeedEntryMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateHomeFeedEntryMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateHomeFeedEntryMetrics([]).allowed, false);
});

test('summarizeHomeFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeHomeFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.home_stream_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateHomeFeedEntryMetrics'.length > 0);
});
