import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionChatAttachmentMetaState, canTransitionChatAttachmentMeta } from '../src/attachmentSanitizerLifecycleCoreEngineStateMachine.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerLifecycleCoreEngineBatchAudit.service';

test('transitionChatAttachmentMetaState aceita progressão válida e bloqueia transição inválida', () => {
  const forward = transitionChatAttachmentMetaState('allowed', 'rejected_type', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, 'rejected_type');

  const same = canTransitionChatAttachmentMeta('allowed', 'allowed');
  assert.equal(same, false);
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_lifecycle_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('transitionChatAttachmentMetaState'.length > 0);
});
