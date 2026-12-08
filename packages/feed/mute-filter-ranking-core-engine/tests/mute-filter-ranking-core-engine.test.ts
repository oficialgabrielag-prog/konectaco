import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreFeedMuteRule } from '../src/muteFilterRankingCoreEngineScorer.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterRankingCoreEngineBatchAudit.service';

test('scoreFeedMuteRule calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreFeedMuteRule({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreFeedMuteRule({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreFeedMuteRule'.length > 0);
});
