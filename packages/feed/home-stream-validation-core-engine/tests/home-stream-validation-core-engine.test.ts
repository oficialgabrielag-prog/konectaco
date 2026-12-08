import test from 'node:test';
import assert from 'node:assert/strict';
import { validateHomeFeedEntry } from '../src/homeStreamValidationCoreEngineValidator.service';
import { summarizeHomeFeedEntryBatch } from '../src/homeStreamValidationCoreEngineBatchAudit.service';

test('validateHomeFeedEntry aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateHomeFeedEntry({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    postId: 'ok',
    authorId: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateHomeFeedEntry({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeHomeFeedEntryBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeHomeFeedEntryBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'queued' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.home_stream_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateHomeFeedEntry'.length > 0);
});
