import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateEventAttendanceSnapshotMetrics } from '../src/eventAttendanceRollupRollup.service';
import { summarizeEventAttendanceSnapshotBatch } from '../src/eventAttendanceRollupBatchAudit.service';

test('aggregateEventAttendanceSnapshotMetrics agrega amostras reais e sinaliza lista vazia', () => {
  const ok = aggregateEventAttendanceSnapshotMetrics([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(aggregateEventAttendanceSnapshotMetrics([]).allowed, false);
});

test('summarizeEventAttendanceSnapshotBatch contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = summarizeEventAttendanceSnapshotBatch([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: 'open' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, 'events.event_attendance_rollup');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('aggregateEventAttendanceSnapshotMetrics'.length > 0);
});
