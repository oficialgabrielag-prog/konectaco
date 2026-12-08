import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDmEligibilityCheck } from '../src/dmPrivacyGateValidationCoreEngineValidator.service';
import { summarizeDmEligibilityCheckBatch } from '../src/dmPrivacyGateValidationCoreEngineBatchAudit.service';

test('validateDmEligibilityCheck aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateDmEligibilityCheck({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    senderId: 'ok',
    recipientPolicy: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateDmEligibilityCheck({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeDmEligibilityCheckBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDmEligibilityCheckBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.dm_privacy_gate_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateDmEligibilityCheck'.length > 0);
});
