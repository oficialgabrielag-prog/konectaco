import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionContentTextSampleState, canTransitionContentTextSample } from '../src/keywordRiskScannerLifecycleCoreEngineStateMachine.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerLifecycleCoreEngineBatchAudit.service';

test('transitionContentTextSampleState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionContentTextSampleState('clean', 'flagged_review', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'flagged_review');

  const same = canTransitionContentTextSample('clean', 'clean');
  assert.equal(same, false);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionContentTextSampleState'.length > 0);
});
