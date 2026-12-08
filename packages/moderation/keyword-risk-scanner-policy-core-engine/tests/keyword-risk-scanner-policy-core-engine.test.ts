import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateContentTextSamplePolicy } from '../src/keywordRiskScannerPolicyCoreEnginePolicy.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerPolicyCoreEngineBatchAudit.service';

test('evaluateContentTextSamplePolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateContentTextSamplePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateContentTextSamplePolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateContentTextSamplePolicy'.length > 0);
});
