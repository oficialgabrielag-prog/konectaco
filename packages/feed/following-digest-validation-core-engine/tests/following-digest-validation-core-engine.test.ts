import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFollowingFeedSlice } from '../src/followingDigestValidationCoreEngineValidator.service';
import { summarizeFollowingFeedSliceBatch } from '../src/followingDigestValidationCoreEngineBatchAudit.service';

test('validateFollowingFeedSlice aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateFollowingFeedSlice({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    viewerId: 'ok',
    authorId: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateFollowingFeedSlice({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeFollowingFeedSliceBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFollowingFeedSliceBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'fresh' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.following_digest_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateFollowingFeedSlice'.length > 0);
});
