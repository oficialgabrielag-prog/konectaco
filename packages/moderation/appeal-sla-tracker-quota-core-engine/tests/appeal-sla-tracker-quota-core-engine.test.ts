import test from 'node:test';
import assert from 'node:assert/strict';
import { ModerationAppealTicketQuotaController } from '../src/appealSlaTrackerQuotaCoreEngineQuota.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerQuotaCoreEngineBatchAudit.service';

test('ModerationAppealTicketQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new ModerationAppealTicketQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_quota_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ModerationAppealTicketQuotaController'.length > 0);
});
