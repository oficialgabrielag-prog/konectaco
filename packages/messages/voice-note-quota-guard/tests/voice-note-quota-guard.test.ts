import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceMessageQuotaQuotaController } from '../src/voiceNoteQuotaGuardQuota.service';
import { summarizeVoiceMessageQuotaBatch } from '../src/voiceNoteQuotaGuardBatchAudit.service';

test('VoiceMessageQuotaQuotaController bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new VoiceMessageQuotaQuotaController(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});

test('summarizeVoiceMessageQuotaBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeVoiceMessageQuotaBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'within_quota' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'messages.voice_note_quota_guard');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('VoiceMessageQuotaQuotaController'.length > 0);
});
