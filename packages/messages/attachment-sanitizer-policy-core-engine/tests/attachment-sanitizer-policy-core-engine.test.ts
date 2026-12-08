import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateChatAttachmentMetaPolicy } from '../src/attachmentSanitizerPolicyCoreEnginePolicy.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerPolicyCoreEngineBatchAudit.service';

test('evaluateChatAttachmentMetaPolicy nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(evaluateChatAttachmentMetaPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = evaluateChatAttachmentMetaPolicy({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_policy_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('evaluateChatAttachmentMetaPolicy'.length > 0);
});
