import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModerationAppealTicket } from '../src/appealSlaTrackerParserCoreEngineParser.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerParserCoreEngineBatchAudit.service';

test('parseModerationAppealTicket higieniza entrada e rejeita texto vazio', () => {
  const ok = parseModerationAppealTicket('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseModerationAppealTicket('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseModerationAppealTicket'.length > 0);
});
