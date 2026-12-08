import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDmEligibilityCheck } from '../src/dmPrivacyGateParserCoreEngineParser.service';
import { summarizeDmEligibilityCheckBatch } from '../src/dmPrivacyGateParserCoreEngineBatchAudit.service';

test('parseDmEligibilityCheck higieniza entrada e rejeita texto vazio', () => {
  const ok = parseDmEligibilityCheck('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseDmEligibilityCheck('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeDmEligibilityCheckBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDmEligibilityCheckBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.dm_privacy_gate_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseDmEligibilityCheck'.length > 0);
});
