import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateGuard } from '../src/rateGuard.service';

test('SlidingWindowRateGuard bloqueia após exceder limite na janela', () => {
  const guard = new SlidingWindowRateGuard(2, 10000);
  assert.equal(guard.consume('user1:post', 1000).allowed, true);
  assert.equal(guard.consume('user1:post', 2000).allowed, true);
  const third = guard.consume('user1:post', 3000);
  assert.equal(third.allowed, false);
  assert.equal(third.retryAfterMs, 8000);

  const afterWindow = guard.consume('user1:post', 12000);
  assert.equal(afterWindow.allowed, true);
});
