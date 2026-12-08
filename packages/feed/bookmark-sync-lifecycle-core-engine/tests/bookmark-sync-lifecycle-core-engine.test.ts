import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionSavedFeedEntryState, canTransitionSavedFeedEntry } from '../src/bookmarkSyncLifecycleCoreEngineStateMachine.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncLifecycleCoreEngineBatchAudit.service';

test('transitionSavedFeedEntryState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionSavedFeedEntryState('saved', 'organized', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'organized');

  const same = canTransitionSavedFeedEntry('saved', 'saved');
  assert.equal(same, false);
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionSavedFeedEntryState'.length > 0);
});
