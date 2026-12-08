import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MusicTrack } from '../types';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { openMusicFullscreen } from './MusicFullscreenModal';

export interface PostAudioPlayerProps {
  postId?: string;
  track?: MusicTrack | null;
  audioUrl?: string | null;
  coverUrl?: string | null;
  hasImage?: boolean;
  startMs?: number | null;
  endMs?: number | null;
  volume?: number | null;
  autoPlay?: boolean;
  className?: string;
}

/**
 * Ícone compacto e discreto de música para publicações da KONNECTA.
 * Apresenta no formato: ♫ Nome da música · Artista
 * Sem barra de reprodução, sem linha de progresso e sem controlos por baixo do post.
 * Integrado com o Gestor Global de Reprodução e navegação inteligente por visibilidade.
 */
export const PostAudioPlayer: React.FC<PostAudioPlayerProps> = ({
  postId,
  track,
  audioUrl,
  coverUrl,
  startMs,
  endMs,
  volume,
  autoPlay = false,
  className = '',
}) => {
  const finalAudioUrl = track?.audio_url || audioUrl || null;
  const rawStartMs =
    startMs ??
    (track as any)?.music_start_ms ??
    (track as any)?.start_ms ??
    track?.metadata?.start_ms ??
    0;
  const rawEndMs =
    endMs !== undefined
      ? endMs
      : ((track as any)?.music_end_ms ??
        (track as any)?.end_ms ??
        track?.metadata?.end_ms ??
        null);
  const rawVolume = volume ?? (track as any)?.music_volume ?? 1;

  const startSec = Math.max(0, Number(rawStartMs || 0) / 1000);
  const explicitEndSec =
    rawEndMs != null && Number(rawEndMs) > Number(rawStartMs || 0)
      ? Number(rawEndMs) / 1000
      : null;
  const targetVolume = Math.max(0, Math.min(1, Number.isFinite(Number(rawVolume)) ? Number(rawVolume) : 1));

  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<string>(`post-${postId || Math.random().toString(36).substring(2, 9)}`);

  const title = track?.title || 'Música';
  const artist = track?.artist && track.artist !== 'Desconhecido' && track.artist !== title ? track.artist : '';

  // Pausa o áudio localmente
  const pauseAudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  // Inicia o áudio localmente e pausa qualquer outra sessão ativa na plataforma
  const playAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !finalAudioUrl) return;

    // Regista a sessão no gestor global — interrompe imediatamente qualquer áudio anterior
    globalPlayback.play({
      id: sessionIdRef.current,
      type: 'post_music',
      element: audio,
      onPause: () => setIsPlaying(false),
      onStop: () => {
        setIsPlaying(false);
        try {
          audio.currentTime = startSec;
        } catch {}
      },
      metadata: { title, artist, postId },
    });

    audio.volume = targetVolume;
    if (audio.currentTime < startSec || (explicitEndSec && audio.currentTime >= explicitEndSec - 0.2)) {
      try {
        audio.currentTime = startSec;
      } catch {}
    }

    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch((err) => {
        console.warn('Reprodução de áudio prevenida pelo browser:', err);
        setIsPlaying(false);
      });
  }, [finalAudioUrl, explicitEndSec, startSec, targetVolume, title, artist, postId]);

  const togglePlayback = useCallback((e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (isPlaying) {
      pauseAudio();
      globalPlayback.pause(sessionIdRef.current);
    } else {
      playAudio();
    }
  }, [isPlaying, pauseAudio, playAudio]);

  // Sincronização com o gestor global (quando outro som começa, este atualiza o estado)
  useEffect(() => {
    const unsubscribe = globalPlayback.subscribe((active) => {
      if (active?.id !== sessionIdRef.current && isPlaying) {
        setIsPlaying(false);
      }
    });
    return () => unsubscribe();
  }, [isPlaying]);

  // Dispara evento para overlays que escutam o estado do áudio do post
  useEffect(() => {
    if (!postId) return;
    window.dispatchEvent(
      new CustomEvent('konecta-post-audio-state', {
        detail: { postId, isPlaying, isMuted: false },
      })
    );
  }, [postId, isPlaying]);

  // Escuta evento personalizado para alternar áudio por postId
  useEffect(() => {
    const handleToggleByPostId = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (postId && customEvent.detail?.postId === postId) {
        togglePlayback();
      }
    };
    window.addEventListener('konecta-toggle-post-audio', handleToggleByPostId);
    return () => window.removeEventListener('konecta-toggle-post-audio', handleToggleByPostId);
  }, [postId, togglePlayback]);

  // Navegação inteligente: Observador de visibilidade (IntersectionObserver)
  // Ao rolar a página, quando o post sai do campo visível (< 25%), pausa imediatamente
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observedTarget = el.closest('article') || el.closest('[data-post-card]') || el;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
            if (audioRef.current && !audioRef.current.paused) {
              pauseAudio();
              globalPlayback.pause(sessionIdRef.current);
            }
          }
        }
      },
      { threshold: [0, 0.1, 0.25, 0.5] }
    );

    observer.observe(observedTarget);
    return () => observer.disconnect();
  }, [pauseAudio]);

  // Limpeza de referências e eventos ao desmontar componente
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.src = '';
        } catch {}
      }
      globalPlayback.pause(sessionIdRef.current);
    };
  }, []);

  if (!finalAudioUrl) return null;

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className={`select-none inline-flex items-center my-1.5 ${className}`}
    >
      <audio
        ref={audioRef}
        src={finalAudioUrl}
        preload="none"
        playsInline
        onTimeUpdate={(e) => {
          const audio = e.currentTarget;
          if (explicitEndSec !== null && audio.currentTime >= explicitEndSec && !audio.paused) {
            audio.currentTime = startSec;
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          if (audioRef.current && startSec > 0) {
            try {
              audioRef.current.currentTime = startSec;
            } catch {}
          }
        }}
      />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          pauseAudio();
          globalPlayback.pause(sessionIdRef.current);
          openMusicFullscreen({
            postId,
            track,
            audioUrl: finalAudioUrl,
            title,
            artist,
            coverUrl: track?.cover_url || coverUrl || null,
            startMs: rawStartMs,
            endMs: rawEndMs,
            volume: targetVolume
          });
        }}
        aria-label={`Abrir música: ${title}`}
        title="Abrir música em ecrã único"
        className={`group inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer max-w-full shadow-2xs active:scale-95 ${
          isPlaying
            ? 'bg-[#1877F2] text-white ring-2 ring-[#1877F2]/25 shadow-xs'
            : 'bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1877F2] border border-[#D8DADF]/70'
        }`}
      >
        <span className="shrink-0 flex items-center justify-center">
          {isPlaying ? (
            <span className="flex items-center gap-0.5 text-white">
              <span className="w-0.5 h-2.5 bg-current rounded-full animate-pulse" />
              <span className="w-0.5 h-3.5 bg-current rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
              <span className="w-0.5 h-2 bg-current rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
            </span>
          ) : (
            <span className="text-[13px] font-bold leading-none select-none text-[#1877F2]">♫</span>
          )}
        </span>

        <span className="truncate max-w-[220px] sm:max-w-[320px]">
          <span className="font-semibold">{title}</span>
          {artist ? (
            <>
              <span className="opacity-60 mx-1">·</span>
              <span className="opacity-90">{artist}</span>
            </>
          ) : null}
        </span>
      </button>
    </div>
  );
};

export const PostMusicIndicator = PostAudioPlayer;
