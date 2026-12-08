import test from 'node:test';
import assert from 'node:assert/strict';
import { clampFeedLimit, extractNextCursor, mergeFeedPages } from '../src/cursorWindow.service';

test('clampFeedLimit respeita intervalo 1..50', () => {
  assert.equal(clampFeedLimit(120), 50);
  assert.equal(clampFeedLimit(0), 1);
  assert.equal(clampFeedLimit(undefined, 25), 25);
});

test('mergeFeedPages remove duplicados e ordena do mais recente ao mais antigo', () => {
  const page1 = [
    { id: 'b', created_at: '2026-11-16T10:00:00Z' },
    { id: 'a', created_at: '2026-11-16T09:00:00Z' }
  ];
  const page2 = [
    { id: 'a', created_at: '2026-11-16T09:00:00Z' },
    { id: 'c', created_at: '2026-11-16T11:00:00Z' }
  ];
  const merged = mergeFeedPages(page1, page2);
  assert.deepEqual(merged.map((x) => x.id), ['c', 'b', 'a']);
  assert.equal(extractNextCursor(merged), '2026-11-16T09:00:00Z');
});
