import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContentTextSample } from '../src/keywordRiskScannerParserCoreEngineParser.service';
import { summarizeContentTextSampleBatch } from '../src/keywordRiskScannerParserCoreEngineBatchAudit.service';

test('parseContentTextSample higieniza entrada e rejeita texto vazio', () => {
  const ok = parseContentTextSample('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseContentTextSample('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeContentTextSampleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeContentTextSampleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'clean' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.keyword_risk_scanner_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseContentTextSample'.length > 0);
});
