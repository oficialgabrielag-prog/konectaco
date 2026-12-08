import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreContentTextSample } from '../src/keywordRiskScannerRankingCoreEngineScorer.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerRankingCoreEngineBatchAudit.service';

test('scoreContentTextSample calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreContentTextSample({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreContentTextSample({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreContentTextSample'.length > 0);
});
