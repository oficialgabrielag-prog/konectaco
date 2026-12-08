import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHomeFeedEntry } from '../src/homeStreamParserCoreEngineParser.service';
import { summarizeHomeFeedEntryBatch } from '../src/homeStreamParserCoreEngineBatchAudit.service';

test('parseHomeFeedEntry higieniza entrada e rejeita texto vazio', () => {
  const ok = parseHomeFeedEntry('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseHomeFeedEntry('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeHomeFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeHomeFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.home_stream_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseHomeFeedEntry'.length > 0);
});
