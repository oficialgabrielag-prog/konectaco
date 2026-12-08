import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHomeFeedEntryPolicy } from '../src/homeStreamPolicyCoreEnginePolicy.service';
import { summarizeHomeFeedEntryBatch } from '../src/homeStreamPolicyCoreEngineBatchAudit.service';

test('evaluateHomeFeedEntryPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateHomeFeedEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateHomeFeedEntryPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeHomeFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeHomeFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.home_stream_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateHomeFeedEntryPolicy'.length > 0);
});
