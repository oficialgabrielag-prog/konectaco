export type ReadingFontSize = 'normal' | 'large' | 'xlarge';
export type ReadingFontFamily = 'sans' | 'serif';
export type ReadingTheme = 'paper' | 'sepia' | 'night';

export interface FocusedReadingPreferences {
  fontSize: ReadingFontSize;
  fontFamily: ReadingFontFamily;
  theme: ReadingTheme;
}

export const DEFAULT_FOCUSED_READING_PREFS: FocusedReadingPreferences = {
  fontSize: 'large',
  fontFamily: 'serif',
  theme: 'paper',
};

const STORAGE_KEY = 'konecta_focused_reading_prefs';

const FONT_SIZE_ORDER: ReadingFontSize[] = ['normal', 'large', 'xlarge'];

export function normalizeFocusedReadingPrefs(
  raw: Partial<FocusedReadingPreferences> | null | undefined
): FocusedReadingPreferences {
  const fontSize: ReadingFontSize =
    raw?.fontSize === 'normal' || raw?.fontSize === 'large' || raw?.fontSize === 'xlarge'
      ? raw.fontSize
      : DEFAULT_FOCUSED_READING_PREFS.fontSize;

  const fontFamily: ReadingFontFamily =
    raw?.fontFamily === 'sans' || raw?.fontFamily === 'serif'
      ? raw.fontFamily
      : DEFAULT_FOCUSED_READING_PREFS.fontFamily;

  const theme: ReadingTheme =
    raw?.theme === 'paper' || raw?.theme === 'sepia' || raw?.theme === 'night'
      ? raw.theme
      : DEFAULT_FOCUSED_READING_PREFS.theme;

  return { fontSize, fontFamily, theme };
}

export function loadFocusedReadingPrefs(): FocusedReadingPreferences {
  if (typeof window === 'undefined') return DEFAULT_FOCUSED_READING_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FOCUSED_READING_PREFS;
    return normalizeFocusedReadingPrefs(JSON.parse(raw));
  } catch {
    return DEFAULT_FOCUSED_READING_PREFS;
  }
}

export function saveFocusedReadingPrefs(prefs: FocusedReadingPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeFocusedReadingPrefs(prefs)));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function stepReadingFontSize(
  current: ReadingFontSize,
  direction: 'up' | 'down'
): ReadingFontSize {
  const idx = FONT_SIZE_ORDER.indexOf(current);
  const safeIdx = idx === -1 ? 1 : idx;
  if (direction === 'up') {
    return FONT_SIZE_ORDER[Math.min(FONT_SIZE_ORDER.length - 1, safeIdx + 1)];
  }
  return FONT_SIZE_ORDER[Math.max(0, safeIdx - 1)];
}

export function estimateReadingTimeMinutes(text: string | null | undefined): number {
  const clean = (text || '').trim();
  if (!clean) return 1;
  const words = clean.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function splitReadingParagraphs(text: string | null | undefined): string[] {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  return blocks.length > 0 ? blocks : [normalized];
}

export interface FocusedThemeTokens {
  pageBgClass: string;
  toolbarBgClass: string;
  headingTextClass: string;
  bodyTextClass: string;
  mutedTextClass: string;
  dividerClass: string;
  controlSurfaceClass: string;
  activeControlClass: string;
  inactiveControlClass: string;
  progressTrackClass: string;
  progressFillClass: string;
}

export function getFocusedThemeTokens(theme: ReadingTheme): FocusedThemeTokens {
  switch (theme) {
    case 'sepia':
      return {
        pageBgClass: 'bg-[#F6F0E4] text-[#2C2418]',
        toolbarBgClass: 'bg-[#F6F0E4]/95 border-[#E5DAC5]',
        headingTextClass: 'text-[#1F1810]',
        bodyTextClass: 'text-[#2C2418]',
        mutedTextClass: 'text-[#6D5D48]',
        dividerClass: 'border-[#E5DAC5]',
        controlSurfaceClass: 'bg-[#EAE0CE]',
        activeControlClass: 'bg-[#FFFDF8] text-[#1F1810] shadow-xs',
        inactiveControlClass: 'text-[#6D5D48] hover:text-[#1F1810]',
        progressTrackClass: 'bg-[#E5DAC5]',
        progressFillClass: 'bg-[#9A6B16]',
      };
    case 'night':
      return {
        pageBgClass: 'bg-[#111827] text-[#E5E7EB]',
        toolbarBgClass: 'bg-[#111827]/95 border-[#1F2937]',
        headingTextClass: 'text-[#F9FAFB] tracking-wide',
        bodyTextClass: 'text-[#E5E7EB] tracking-[0.01em]',
        mutedTextClass: 'text-[#9CA3AF]',
        dividerClass: 'border-[#1F2937]',
        controlSurfaceClass: 'bg-[#1F2937]',
        activeControlClass: 'bg-[#374151] text-[#F9FAFB] shadow-xs',
        inactiveControlClass: 'text-[#9CA3AF] hover:text-[#F9FAFB]',
        progressTrackClass: 'bg-[#1F2937]',
        progressFillClass: 'bg-[#F5BD35]',
      };
    case 'paper':
    default:
      return {
        pageBgClass: 'bg-[#FCFCFA] text-[#1F2937]',
        toolbarBgClass: 'bg-[#FCFCFA]/95 border-[#E5E7EB]',
        headingTextClass: 'text-[#102D57]',
        bodyTextClass: 'text-[#1F2937]',
        mutedTextClass: 'text-[#6B7280]',
        dividerClass: 'border-[#E5E7EB]',
        controlSurfaceClass: 'bg-[#F3F4F6]',
        activeControlClass: 'bg-white text-[#102D57] shadow-xs',
        inactiveControlClass: 'text-[#6B7280] hover:text-[#102D57]',
        progressTrackClass: 'bg-[#E5E7EB]',
        progressFillClass: 'bg-[#102D57]',
      };
  }
}

export function getFocusedProseClasses(prefs: FocusedReadingPreferences): {
  fontStyle: React.CSSProperties;
  sizeClass: string;
  titleClass: string;
} {
  const fontStyle: React.CSSProperties =
    prefs.fontFamily === 'serif'
      ? { fontFamily: "'Lora', Georgia, Cambria, serif" }
      : { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" };

  const sizeClass =
    prefs.fontSize === 'normal'
      ? 'text-[17px] leading-[1.8]'
      : prefs.fontSize === 'xlarge'
      ? 'text-[21px] sm:text-[22px] leading-[1.88]'
      : 'text-[19px] sm:text-[20px] leading-[1.84]';

  const titleClass =
    prefs.fontSize === 'xlarge'
      ? 'text-3xl sm:text-[42px] leading-[1.18]'
      : 'text-3xl sm:text-4xl leading-[1.2]';

  return { fontStyle, sizeClass, titleClass };
}
