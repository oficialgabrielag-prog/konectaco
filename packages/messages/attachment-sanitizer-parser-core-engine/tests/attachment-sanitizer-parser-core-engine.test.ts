import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatAttachmentMeta } from '../src/attachmentSanitizerParserCoreEngineParser.service';
import { summarizeChatAttachmentMetaBatch } from '../src/attachmentSanitizerParserCoreEngineBatchAudit.service';

test('parseChatAttachmentMeta higieniza entrada e rejeita texto vazio', () => {
  const ok = parseChatAttachmentMeta('  Dados   válidos\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = parseChatAttachmentMeta('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});

test('summarizeChatAttachmentMetaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeChatAttachmentMetaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'allowed' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.attachment_sanitizer_parser_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('parseChatAttachmentMeta'.length > 0);
});
