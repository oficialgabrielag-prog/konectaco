import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAuthSessionClaim } from '../src/authTokenClaimsValidatorValidator.service';
import { summarizeAuthSessionClaimBatch } from '../src/authTokenClaimsValidatorBatchAudit.service';

test('validateAuthSessionClaim aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateAuthSessionClaim({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    userId: 'ok',
    email: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateAuthSessionClaim({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeAuthSessionClaimBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeAuthSessionClaimBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'valid' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'auth.auth_token_claims_validator');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateAuthSessionClaim'.length > 0);
});
