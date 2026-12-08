import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAdaptiveVideoVariant } from '../src/videoHlsAdaptiveParserParser.service';
import { summarizeAdaptiveVideoVariantBatch } from '../src/videoHlsAdaptiveParserBatchAudit.service';

test('parseAdaptiveVideoVariant higieniza entrada e rejeita texto vazio', () => {
  const ok = parseAdaptiveVideoVariant('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseAdaptiveVideoVariant('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeAdaptiveVideoVariantBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeAdaptiveVideoVariantBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'parsed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'videos.video_hls_adaptive_parser');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseAdaptiveVideoVariant'.length > 0);
});
