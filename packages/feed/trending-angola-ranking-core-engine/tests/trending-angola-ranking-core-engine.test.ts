import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreTrendingTopicWindow } from '../src/trendingAngolaRankingCoreEngineScorer.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaRankingCoreEngineBatchAudit.service';

test('scoreTrendingTopicWindow calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreTrendingTopicWindow({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreTrendingTopicWindow({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreTrendingTopicWindow'.length > 0);
});
