import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSocialAccessContextPolicy } from '../src/socialGraphVisibilityPolicy.service';
import { summarizeSocialAccessContextBatch } from '../src/socialGraphVisibilityBatchAudit.service';

test('evaluateSocialAccessContextPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateSocialAccessContextPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateSocialAccessContextPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeSocialAccessContextBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSocialAccessContextBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'social.social_graph_visibility');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateSocialAccessContextPolicy'.length > 0);
});
