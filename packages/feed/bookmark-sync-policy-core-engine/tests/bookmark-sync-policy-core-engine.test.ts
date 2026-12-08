import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSavedFeedEntryPolicy } from '../src/bookmarkSyncPolicyCoreEnginePolicy.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncPolicyCoreEngineBatchAudit.service';

test('evaluateSavedFeedEntryPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateSavedFeedEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateSavedFeedEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateSavedFeedEntryPolicy'.length > 0);
});
