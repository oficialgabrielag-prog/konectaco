import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_A11Y_PREFERENCES, normalizeA11yPreferences } from '../src/a11yProfile.service';

test('normalizeA11yPreferences aplica valores padrão seguros', () => {
  assert.deepEqual(normalizeA11yPreferences(), DEFAULT_A11Y_PREFERENCES);
});

test('normalizeA11yPreferences limita intervalos extremos', () => {
  const prefs = normalizeA11yPreferences({
    fontScale: 5,
    lineHeight: 0.4,
    highContrast: true,
    reducedMotion: true
  });
  assert.equal(prefs.fontScale, 1.6);
  assert.equal(prefs.lineHeight, 1.2);
  assert.equal(prefs.highContrast, true);
  assert.equal(prefs.reducedMotion, true);
});
