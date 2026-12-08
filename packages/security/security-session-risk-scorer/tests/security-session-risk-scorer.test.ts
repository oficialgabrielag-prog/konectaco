import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreSessionRiskSignal } from '../src/securitySessionRiskScorerScorer.service';
import { summarizeSessionRiskSignalBatch } from '../src/securitySessionRiskScorerBatchAudit.service';

test('scoreSessionRiskSignal calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreSessionRiskSignal({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreSessionRiskSignal({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeSessionRiskSignalBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSessionRiskSignalBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'low_risk' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'security.security_session_risk_scorer');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreSessionRiskSignal'.length > 0);
});
