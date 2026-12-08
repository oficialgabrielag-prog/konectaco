import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMusicTrackMetadata } from '../src/musicTrackStudioValidatorValidator.service';
import { summarizeMusicTrackMetadataBatch } from '../src/musicTrackStudioValidatorBatchAudit.service';

test('validateMusicTrackMetadata aprova payload completo e rejeita entradas incompletas', () => {
  const valid = validateMusicTrackMetadata({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000,
    trackId: 'ok',
    title: 'ok'
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = validateMusicTrackMetadata({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});

test('summarizeMusicTrackMetadataBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeMusicTrackMetadataBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'uploaded' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'music.music_track_studio_validator');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('validateMusicTrackMetadata'.length > 0);
});
