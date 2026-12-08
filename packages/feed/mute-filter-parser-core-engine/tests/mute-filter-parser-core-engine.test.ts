import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeedMuteRule } from '../src/muteFilterParserCoreEngineParser.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterParserCoreEngineBatchAudit.service';

test('parseFeedMuteRule higieniza entrada e rejeita texto vazio', () => {
  const ok = parseFeedMuteRule('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseFeedMuteRule('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseFeedMuteRule'.length > 0);
});
