import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreModerationAppealTicket } from '../src/appealSlaTrackerRankingCoreEngineScorer.service';
import { summarizeModerationAppealTicketBatch } from '../src/appealSlaTrackerRankingCoreEngineBatchAudit.service';

test('scoreModerationAppealTicket calcula pontuação normalizada entre 0 e 100', () => {
  const res = scoreModerationAppealTicket({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => scoreModerationAppealTicket({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});

test('summarizeModerationAppealTicketBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeModerationAppealTicketBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'pending' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'moderation.appeal_sla_tracker_ranking_core_engine');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('scoreModerationAppealTicket'.length > 0);
});
