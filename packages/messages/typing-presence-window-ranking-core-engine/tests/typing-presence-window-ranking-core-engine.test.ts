import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreTypingPresenceEntry } from '../src/typingPresenceWindowRankingCoreEngineScorer.service';
import { summarizeTypingPresenceEntryBatch } from '../src/typingPresenceWindowRankingCoreEngineBatchAudit.service';

test('scoreTypingPresenceEntry calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreTypingPresenceEntry({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreTypingPresenceEntry({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeTypingPresenceEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTypingPresenceEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'typing' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.typing_presence_window_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreTypingPresenceEntry'.length > 0);
});
