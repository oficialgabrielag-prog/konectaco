import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionFollowingFeedSliceState, canTransitionFollowingFeedSlice } from '../src/followingDigestLifecycleCoreEngineStateMachine.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestLifecycleCoreEngineBatchAudit.service';

test('transitionFollowingFeedSliceState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionFollowingFeedSliceState('fresh', 'catching_up', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'catching_up');

  const same = canTransitionFollowingFeedSlice('fresh', 'fresh');
  assert.equal(same, false);
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionFollowingFeedSliceState'.length > 0);
});
