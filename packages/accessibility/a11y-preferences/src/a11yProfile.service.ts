export interface A11yPreferences {
  fontScale: number;
  lineHeight: number;
  highContrast: boolean;
  reducedMotion: boolean;
}

export const DEFAULT_A11Y_PREFERENCES: A11yPreferences = {
  fontScale: 1,
  lineHeight: 1.5,
  highContrast: false,
  reducedMotion: false
};

export function normalizeA11yPreferences(input?: Partial<A11yPreferences>): A11yPreferences {
  const rawScale = typeof input?.fontScale === 'number' && Number.isFinite(input.fontScale) ? input.fontScale : 1;
  const rawLine = typeof input?.lineHeight === 'number' && Number.isFinite(input.lineHeight) ? input.lineHeight : 1.5;

  return {
    fontScale: Number(Math.max(0.85, Math.min(1.6, rawScale)).toFixed(2)),
    lineHeight: Number(Math.max(1.2, Math.min(2.2, rawLine)).toFixed(2)),
    highContrast: Boolean(input?.highContrast),
    reducedMotion: Boolean(input?.reducedMotion)
  };
}
