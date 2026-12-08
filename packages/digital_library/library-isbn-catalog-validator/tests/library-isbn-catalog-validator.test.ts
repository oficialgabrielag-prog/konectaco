import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDigitalBookEntry } from '../src/libraryIsbnCatalogValidatorValidator.service';
import { summarizeDigitalBookEntryBatch } from '../src/libraryIsbnCatalogValidatorBatchAudit.service';

test('validateDigitalBookEntry aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateDigitalBookEntry({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    bookId: 'ok',
    title: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateDigitalBookEntry({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeDigitalBookEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeDigitalBookEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'draft' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'digital_library.library_isbn_catalog_validator');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateDigitalBookEntry'.length > 0);
});
