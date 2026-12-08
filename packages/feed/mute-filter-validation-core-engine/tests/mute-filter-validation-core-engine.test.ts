import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFeedMuteRule } from '../src/muteFilterValidationCoreEngineValidator.service';
import { summarizeFeedMuteRuleBatch } from '../src/muteFilterValidationCoreEngineBatchAudit.service';

test('validateFeedMuteRule aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateFeedMuteRule({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    ownerId: 'ok',
    mutedKeyword: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateFeedMuteRule({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeFeedMuteRuleBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeFeedMuteRuleBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'active' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'feed.mute_filter_validation_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateFeedMuteRule'.length > 0);
});
