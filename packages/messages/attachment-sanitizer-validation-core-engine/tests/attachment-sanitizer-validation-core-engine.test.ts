import test from 'node:test';
import assert from 'node:assert/strict';
import { validateChatAttachmentMeta } from '../src/attachmentSanitizerValidationCoreEngineValidator.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerValidationCoreEngineBatchAudit.service';

test('validateChatAttachmentMeta aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateChatAttachmentMeta({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    kind: 'ok',
    url: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateChatAttachmentMeta({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateChatAttachmentMeta'.length > 0);
});
