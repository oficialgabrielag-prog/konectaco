import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSavedFeedEntry } from '../src/bookmarkSyncParserCoreEngineParser.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncParserCoreEngineBatchAudit.service';

test('parseSavedFeedEntry higieniza entrada e rejeita texto vazio', () => {
  const ok = parseSavedFeedEntry('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseSavedFeedEntry('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseSavedFeedEntry'.length > 0);
});
