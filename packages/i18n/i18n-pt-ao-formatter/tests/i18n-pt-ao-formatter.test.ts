import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocaleMessageSpec } from '../src/i18nPtAoFormatterParser.service';
import { summarizeLocaleMessageSpecBatch } from '../src/i18nPtAoFormatterBatchAudit.service';

test('parseLocaleMessageSpec higieniza entrada e rejeita texto vazio', () => {
  const ok = parseLocaleMessageSpec('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseLocaleMessageSpec('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeLocaleMessageSpecBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeLocaleMessageSpecBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'formatted' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'i18n.i18n_pt_ao_formatter');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseLocaleMessageSpec'.length > 0);
});
