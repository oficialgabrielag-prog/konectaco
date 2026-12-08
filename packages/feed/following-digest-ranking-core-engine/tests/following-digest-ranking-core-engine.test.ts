import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFollowingFeedSlice } from '../src/followingDigestRankingCoreEngineScorer.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestRankingCoreEngineBatchAudit.service';

test('scoreFollowingFeedSlice calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreFollowingFeedSlice({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreFollowingFeedSlice({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreFollowingFeedSlice'.length > 0);
});
