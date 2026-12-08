import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContentTextSample } from '../src/keywordRiskScannerValidationCoreEngineValidator.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerValidationCoreEngineBatchAudit.service';

test('validateContentTextSample aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateContentTextSample({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    text: 'ok',
    matchedTermsCount: 10
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateContentTextSample({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateContentTextSample'.length > 0);
});
