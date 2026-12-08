import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSavedFeedEntry } from '../src/bookmarkSyncValidationCoreEngineValidator.service';
import { summarizeSavedFeedEntryBatch } from '../src/bookmarkSyncValidationCoreEngineBatchAudit.service';

test('validateSavedFeedEntry aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateSavedFeedEntry({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    userId: 'ok',
    itemId: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateSavedFeedEntry({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeSavedFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeSavedFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'saved' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.bookmark_sync_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateSavedFeedEntry'.length > 0);
});
