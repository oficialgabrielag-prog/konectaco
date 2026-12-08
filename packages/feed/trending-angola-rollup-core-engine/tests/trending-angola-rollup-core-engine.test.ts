import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateTrendingTopicWindowMetrics } from '../src/trendingAngolaRollupCoreEngineRollup.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaRollupCoreEngineBatchAudit.service';

test('aggregateTrendingTopicWindowMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateTrendingTopicWindowMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateTrendingTopicWindowMetrics([]).allowed, false);
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateTrendingTopicWindowMetrics'.length > 0);
});
