import test from 'node:test';
import assert from 'node:assert/strict';
import { ContentTextSampleQuotaController } from '../src/keywordRiskScannerQuotaCoreEngineQuota.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerQuotaCoreEngineBatchAudit.service';

test('ContentTextSampleQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new ContentTextSampleQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_quota_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('ContentTextSampleQuotaController'.length > 0);
});
