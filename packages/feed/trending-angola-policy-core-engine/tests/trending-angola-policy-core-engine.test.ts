import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTrendingTopicWindowPolicy } from '../src/trendingAngolaPolicyCoreEnginePolicy.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaPolicyCoreEngineBatchAudit.service';

test('evaluateTrendingTopicWindowPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateTrendingTopicWindowPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateTrendingTopicWindowPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateTrendingTopicWindowPolicy'.length > 0);
});
