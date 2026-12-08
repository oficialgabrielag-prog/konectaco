import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateSavedFeedEntryMetrics } from '../src/bookmarkSyncRollupCoreEngineRollup.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncRollupCoreEngineBatchAudit.service';

test('aggregateSavedFeedEntryMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateSavedFeedEntryMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateSavedFeedEntryMetrics([]).allowed, false);
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateSavedFeedEntryMetrics'.length > 0);
});
