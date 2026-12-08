import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePostMediaAttachment } from '../src/postAttachmentGuardValidator.service';
import { summarizePostMediaAttachmentBatch } from '../src/postAttachmentGuardBatchAudit.service';

test('validatePostMediaAttachment aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validatePostMediaAttachment({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    mediaUrl: 'ok',
    mimeType: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validatePostMediaAttachment({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizePostMediaAttachmentBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizePostMediaAttachmentBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'posts.post_attachment_guard');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validatePostMediaAttachment'.length > 0);
});
