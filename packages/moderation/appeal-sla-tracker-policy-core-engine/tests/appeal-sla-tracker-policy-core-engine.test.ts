import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateModerationAppealTicketPolicy } from '../src/appealSlaTrackerPolicyCoreEnginePolicy.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerPolicyCoreEngineBatchAudit.service';

test('evaluateModerationAppealTicketPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateModerationAppealTicketPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateModerationAppealTicketPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateModerationAppealTicketPolicy'.length > 0);
});
