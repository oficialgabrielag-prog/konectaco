import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreSavedFeedEntry } from '../src/bookmarkSyncRankingCoreEngineScorer.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncRankingCoreEngineBatchAudit.service';

test('scoreSavedFeedEntry calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreSavedFeedEntry({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreSavedFeedEntry({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreSavedFeedEntry'.length > 0);
});
