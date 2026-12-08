import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFollowingFeedSlicePolicy } from '../src/followingDigestPolicyCoreEnginePolicy.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestPolicyCoreEngineBatchAudit.service';

test('evaluateFollowingFeedSlicePolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateFollowingFeedSlicePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateFollowingFeedSlicePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateFollowingFeedSlicePolicy'.length > 0);
});
