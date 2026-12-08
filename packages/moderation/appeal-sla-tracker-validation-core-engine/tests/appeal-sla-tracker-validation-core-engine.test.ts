import test from 'node:test';
import assert from 'node:assert/strict';
import { validateModerationAppealTicket } from '../src/appealSlaTrackerValidationCoreEngineValidator.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerValidationCoreEngineBatchAudit.service';

test('validateModerationAppealTicket aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateModerationAppealTicket({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    appealId: 'ok',
    submittedAtMs: 10
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateModerationAppealTicket({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateModerationAppealTicket'.length > 0);
});
