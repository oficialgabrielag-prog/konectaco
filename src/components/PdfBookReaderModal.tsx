import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X, BookOpen, Download, ExternalLink, ZoomIn, ZoomOut, Moon, Sun, BookMarked, Loader2 } from 'lucide-react';
import { useHideBottomNav } from '../context/UIContext';
import { resolvePublicMediaUrl } from '../lib/mediaStorage';
import { downloadFileSecurely } from '../lib/fileDownload';

interface PdfBookReaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  author?: string;
  pdfUrl?: string | null;
  bookContent?: string | null;
  chapters?: Array<{ id: string; title: string; content?: string; chapter_number?: number }>;
}

export const PdfBookReaderModal: React.FC<PdfBookReaderModalProps> = ({
  isOpen,
  onClose,
  title,
  author,
  pdfUrl,
  bookContent,
  chapters = []
}) => {
  useHideBottomNav('pdf-book-reader', isOpen);

  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>('light');
  const [fontSize, setFontSize] = useState<number>(16);
  const [activeChapterIndex, setActiveChapterIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'chapters' | 'pdf'>(pdfUrl ? 'pdf' : 'chapters');
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async (url: string) => {
    if (!url || downloading) return;
    setDownloading(true);
    try {
      const filename = `${title || 'Livro-Konecta'}.pdf`;
      await downloadFileSecurely(url, filename);
    } catch (err) {
      console.error('Erro ao descarregar PDF:', err);
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedPdf = resolvePublicMediaUrl(pdfUrl);
  const currentChapter = chapters[activeChapterIndex] || null;
  const displayText = currentChapter?.content || bookContent || 'Sem conteúdo de texto disponível para esta obra. Utiliza a visualização em PDF se disponível.';

  const themeClasses = {
    light: 'bg-[#FDFBF7] text-[#1C1E21]',
    sepia: 'bg-[#F4ECD8] text-[#3D3226]',
    dark: 'bg-[#12161F] text-[#E4E6EB]'
  }[theme];

  const content = (
    <div
      className="fixed inset-0 z-[10030] bg-black/80 backdrop-blur-sm flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Leitor: ${title}`}
    >
      {/* Top Header */}
      <header className="h-14 px-4 sm:px-6 bg-[#0B1F44] text-white flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Voltar"
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors text-white shrink-0"
          >
            <ArrowLeft size={21} />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold truncate">{title}</h1>
            {author && <p className="text-[11px] text-white/75 truncate">{author}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {resolvedPdf && (
            <div className="hidden sm:flex items-center gap-1 bg-white/10 rounded-lg p-1">
              <button
                type="button"
                onClick={() => setViewMode('chapters')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                  viewMode === 'chapters' ? 'bg-white text-[#0B1F44]' : 'text-white hover:bg-white/10'
                }`}
              >
                Capítulos
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                  viewMode === 'pdf' ? 'bg-white text-[#0B1F44]' : 'text-white hover:bg-white/10'
                }`}
              >
                PDF Original
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 bg-white/10 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Tema Claro"
              className={`w-7 h-7 rounded flex items-center justify-center text-xs ${
                theme === 'light' ? 'bg-white text-slate-900 font-bold' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Sun size={14} />
            </button>
            <button
              type="button"
              onClick={() => setTheme('sepia')}
              aria-label="Tema Sépia"
              className={`w-7 h-7 rounded flex items-center justify-center text-xs ${
                theme === 'sepia' ? 'bg-[#EBD9B4] text-[#3D3226] font-bold' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <BookMarked size={14} />
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Tema Escuro"
              className={`w-7 h-7 rounded flex items-center justify-center text-xs ${
                theme === 'dark' ? 'bg-[#1C2433] text-white font-bold' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Moon size={14} />
            </button>
          </div>

          <div className="hidden md:flex items-center gap-1 bg-white/10 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(12, s - 2))}
              aria-label="Diminuir letra"
              className="w-7 h-7 rounded hover:bg-white/10 text-white flex items-center justify-center text-xs font-bold"
            >
              A-
            </button>
            <span className="text-xs font-bold text-white px-1 tabular-nums">{fontSize}px</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(26, s + 2))}
              aria-label="Aumentar letra"
              className="w-7 h-7 rounded hover:bg-white/10 text-white flex items-center justify-center text-xs font-bold"
            >
              A+
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition-colors"
          >
            <X size={21} />
          </button>
        </div>
      </header>

      {/* Main Reader Viewport */}
      <div className={`flex-1 flex overflow-hidden ${themeClasses}`}>
        {/* Chapters Sidebar (if chapters exist and in chapter mode) */}
        {chapters.length > 0 && viewMode === 'chapters' && (
          <aside className="w-72 border-r border-black/10 hidden lg:flex flex-col overflow-y-auto p-4 shrink-0 bg-black/5">
            <h3 className="text-xs font-bold uppercase tracking-wider opacity-70 mb-3">
              Índice ({chapters.length} capítulos)
            </h3>
            <div className="space-y-1.5">
              {chapters.map((ch, idx) => (
                <button
                  key={ch.id || idx}
                  type="button"
                  onClick={() => setActiveChapterIndex(idx)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
                    activeChapterIndex === idx
                      ? 'bg-[#1877F2] text-white shadow-xs'
                      : 'hover:bg-black/10 opacity-90'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-black/10 flex items-center justify-center text-[10px] shrink-0 font-bold">
                    {idx + 1}
                  </span>
                  <span className="truncate">{ch.title || `Capítulo ${idx + 1}`}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-6 sm:p-12 flex flex-col items-center">
          {resolvedPdf && viewMode === 'pdf' ? (
            <div className="w-full max-w-4xl h-full flex flex-col items-center">
              <div className="w-full mb-3 flex items-center justify-between">
                <span className="text-xs font-bold opacity-75">Visualizador de Documento PDF</span>
                <button
                  type="button"
                  onClick={() => handleDownload(resolvedPdf)}
                  disabled={downloading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold hover:bg-[#0866D1] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {downloading ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  <span>{downloading ? 'A descarregar...' : 'Descarregar PDF'}</span>
                </button>
              </div>
              <iframe
                src={`${resolvedPdf}#toolbar=1&view=FitH`}
                title={title}
                className="w-full flex-1 rounded-xl border border-black/15 bg-white shadow-lg min-h-[75vh]"
              />
            </div>
          ) : (
            <article className="w-full max-w-2xl space-y-6">
              {currentChapter && (
                <div className="pb-4 border-b border-black/10">
                  <span className="text-xs font-bold text-[#1877F2] uppercase tracking-wider">
                    Capítulo {activeChapterIndex + 1}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-tight">
                    {currentChapter.title}
                  </h2>
                </div>
              )}

              <div
                className="leading-relaxed whitespace-pre-wrap font-serif space-y-4"
                style={{ fontSize: `${fontSize}px`, lineHeight: 1.75 }}
              >
                {displayText}
              </div>

              {chapters.length > 1 && (
                <div className="pt-8 mt-12 border-t border-black/10 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={activeChapterIndex === 0}
                    onClick={() => setActiveChapterIndex((i) => Math.max(0, i - 1))}
                    className="px-4 py-2 rounded-xl bg-black/10 hover:bg-black/20 text-xs font-bold disabled:opacity-30 transition-colors"
                  >
                    ← Capítulo Anterior
                  </button>
                  <span className="text-xs font-semibold opacity-70 tabular-nums">
                    {activeChapterIndex + 1} de {chapters.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeChapterIndex >= chapters.length - 1}
                    onClick={() => setActiveChapterIndex((i) => Math.min(chapters.length - 1, i + 1))}
                    className="px-4 py-2 rounded-xl bg-black/10 hover:bg-black/20 text-xs font-bold disabled:opacity-30 transition-colors"
                  >
                    Próximo Capítulo →
                  </button>
                </div>
              )}
            </article>
          )}
        </main>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
