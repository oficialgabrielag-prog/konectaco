import test from 'node:test';
import assert from 'node:assert/strict';
import { formatKwanza, fromCentimos, toCentimos, validateAngolanIban } from '../src/aoaCurrency.service';

test('toCentimos e fromCentimos preservam precisão exata', () => {
  assert.equal(toCentimos(15000.55), 1500055);
  assert.equal(fromCentimos(1500055), 15000.55);
  assert.throws(() => toCentimos(-1));
});

test('formatKwanza inclui sufixo Kz', () => {
  const out = formatKwanza(5000);
  assert.ok(out.endsWith('Kz'));
  assert.ok(out.includes('5'));
});

test('validateAngolanIban aceita AO06 válido e rejeita inválidos', () => {
  const ok = validateAngolanIban('AO06 0040 0000 1234 5678 9012 3');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'AO06004000001234567890123');
  assert.equal(validateAngolanIban('PT50000000000000000000000').valid, false);
});
