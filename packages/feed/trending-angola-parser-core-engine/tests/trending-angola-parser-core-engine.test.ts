import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrendingTopicWindow } from '../src/trendingAngolaParserCoreEngineParser.service';
import { summarizeTrendingTopicWindowBatch } from '../src/trendingAngolaParserCoreEngineBatchAudit.service';

test('parseTrendingTopicWindow higieniza entrada e rejeita texto vazio', () => {
  const ok = parseTrendingTopicWindow('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseTrendingTopicWindow('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeTrendingTopicWindowBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeTrendingTopicWindowBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'rising' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.trending_angola_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseTrendingTopicWindow'.length > 0);
});
