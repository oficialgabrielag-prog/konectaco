import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateFollowingFeedSliceMetrics } from '../src/followingDigestRollupCoreEngineRollup.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestRollupCoreEngineBatchAudit.service';

test('aggregateFollowingFeedSliceMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateFollowingFeedSliceMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateFollowingFeedSliceMetrics([]).allowed, false);
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_rollup_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateFollowingFeedSliceMetrics'.length > 0);
});
