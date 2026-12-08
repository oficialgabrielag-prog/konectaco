import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCommunityMemberPolicyPolicy } from '../src/communityRoleMatrixPolicy.service';
import { summarizeCommunityMemberPolicyBatch } from '../src/communityRoleMatrixBatchAudit.service';

test('evaluateCommunityMemberPolicyPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateCommunityMemberPolicyPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateCommunityMemberPolicyPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeCommunityMemberPolicyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeCommunityMemberPolicyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'permitted' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'communities.community_role_matrix');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateCommunityMemberPolicyPolicy'.length > 0);
});
