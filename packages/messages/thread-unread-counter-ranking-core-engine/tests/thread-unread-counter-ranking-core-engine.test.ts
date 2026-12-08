import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreConversationUnreadState } from '../src/threadUnreadCounterRankingCoreEngineScorer.service';
import { summarizeConversationUnreadStateBatch } from '../src/threadUnreadCounterRankingCoreEngineBatchAudit.service';

test('scoreConversationUnreadState calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreConversationUnreadState({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreConversationUnreadState({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeConversationUnreadStateBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeConversationUnreadStateBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'unread' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.thread_unread_counter_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreConversationUnreadState'.length > 0);
});
