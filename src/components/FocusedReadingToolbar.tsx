import React, { useEffect, useState } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import {
  FocusedReadingPreferences,
  getFocusedThemeTokens,
  ReadingTheme,
  stepReadingFontSize,
} from '../lib/focusedReading';

interface FocusedReadingToolbarProps {
  prefs: FocusedReadingPreferences;
  onChangePrefs: (next: FocusedReadingPreferences) => void;
  onExit: () => void;
}

const THEME_OPTIONS: Array<{ id: ReadingTheme; label: string }> = [
  { id: 'paper', label: 'Claro' },
  { id: 'sepia', label: 'Sépia' },
  { id: 'night', label: 'Escuro' },
];

export const FocusedReadingToolbar: React.FC<FocusedReadingToolbarProps> = ({
  prefs,
  onChangePrefs,
  onExit,
}) => {
  const [scrollProgress, setScrollProgress] = useState(0);
  const tokens = getFocusedThemeTokens(prefs.theme);

  useEffect(() => {
    const updateProgress = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      const pct = Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100)));
      setScrollProgress(pct);
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onExit]);

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-200 pt-safe ${tokens.toolbarBgClass}`}
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${tokens.inactiveControlClass}`}
          aria-label="Sair do modo de leitura focada"
        >
          <ArrowLeft size={17} aria-hidden="true" />
          <span className="hidden sm:inline">Sair da leitura</span>
          <span className="sm:hidden">Sair</span>
        </button>

        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
          {/* Font Family Segmented Control */}
          <div
            className={`inline-flex items-center p-1 rounded-xl gap-0.5 shrink-0 ${tokens.controlSurfaceClass}`}
            role="group"
            aria-label="Tipo de letra"
          >
            <button
              type="button"
              onClick={() => onChangePrefs({ ...prefs, fontFamily: 'sans' })}
              aria-pressed={prefs.fontFamily === 'sans'}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                prefs.fontFamily === 'sans'
                  ? tokens.activeControlClass
                  : tokens.inactiveControlClass
              }`}
            >
              Sans
            </button>
            <button
              type="button"
              onClick={() => onChangePrefs({ ...prefs, fontFamily: 'serif' })}
              aria-pressed={prefs.fontFamily === 'serif'}
              style={{ fontFamily: "'Lora', Georgia, serif" }}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                prefs.fontFamily === 'serif'
                  ? tokens.activeControlClass
                  : tokens.inactiveControlClass
              }`}
            >
              Serifa
            </button>
          </div>

          {/* Font Size Stepper */}
          <div
            className={`inline-flex items-center p-1 rounded-xl gap-0.5 shrink-0 ${tokens.controlSurfaceClass}`}
            role="group"
            aria-label="Tamanho do texto"
          >
            <button
              type="button"
              onClick={() =>
                onChangePrefs({
                  ...prefs,
                  fontSize: stepReadingFontSize(prefs.fontSize, 'down'),
                })
              }
              disabled={prefs.fontSize === 'normal'}
              aria-label="Diminuir tamanho do texto"
              className={`min-w-[34px] min-h-[34px] rounded-lg inline-flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${tokens.inactiveControlClass}`}
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <span
              className={`px-1.5 text-xs font-bold tabular-nums select-none ${tokens.headingTextClass}`}
            >
              A
            </span>
            <button
              type="button"
              onClick={() =>
                onChangePrefs({
                  ...prefs,
                  fontSize: stepReadingFontSize(prefs.fontSize, 'up'),
                })
              }
              disabled={prefs.fontSize === 'xlarge'}
              aria-label="Aumentar tamanho do texto"
              className={`min-w-[34px] min-h-[34px] rounded-lg inline-flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${tokens.inactiveControlClass}`}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>

          {/* Surface Theme Segmented Control */}
          <div
            className={`inline-flex items-center p-1 rounded-xl gap-0.5 shrink-0 ${tokens.controlSurfaceClass}`}
            role="group"
            aria-label="Tema de leitura"
          >
            {THEME_OPTIONS.map((option) => {
              const isActive = prefs.theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChangePrefs({ ...prefs, theme: option.id })}
                  aria-pressed={isActive}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive ? tokens.activeControlClass : tokens.inactiveControlClass
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle Scroll Reading Progress Bar */}
      <div className={`w-full h-[2px] ${tokens.progressTrackClass}`} aria-hidden="true">
        <div
          className={`h-full transition-[width] duration-150 ${tokens.progressFillClass}`}
          style={{ width: `${scrollProgress}%` }}
        />
      </div>
    </header>
  );
};
