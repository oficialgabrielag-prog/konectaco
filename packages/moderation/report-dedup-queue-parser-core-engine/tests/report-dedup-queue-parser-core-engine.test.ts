import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModerationReportKey } from '../src/reportDedupQueueParserCoreEngineParser.service';
import { summarizeModerationReportKeyBatch } from '../src/reportDedupQueueParserCoreEngineBatchAudit.service';

test('parseModerationReportKey higieniza entrada e rejeita texto vazio', () => {
  const ok = parseModerationReportKey('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseModerationReportKey('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeModerationReportKeyBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationReportKeyBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'opened' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.report_dedup_queue_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseModerationReportKey'.length > 0);
});
