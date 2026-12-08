import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreColorContrastPair } from '../src/accessibilityContrastValidatorScorer.service';
import { summarizeColorContrastPairBatch } from '../src/accessibilityContrastValidatorBatchAudit.service';

test('scoreColorContrastPair calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreColorContrastPair({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreColorContrastPair({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeColorContrastPairBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeColorContrastPairBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'passes_aaa' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'accessibility.accessibility_contrast_validator');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreColorContrastPair'.length > 0);
});
