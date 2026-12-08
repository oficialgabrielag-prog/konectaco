import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Disc3, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { MusicTrack } from '../types';
import { useHideBottomNav } from '../context/UIContext';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { cldImage } from '../lib/cloudinary';

export interface MusicFullscreenPayload {
  postId?: string;
  track?: MusicTrack | null;
  audioUrl?: string | null;
  title?: string;
  artist?: string;
  coverUrl?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  volume?: number | null;
  onCloseCallback?: () => void;
}

export function openMusicFullscreen(payload: MusicFullscreenPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('konecta-open-music-fullscreen', { detail: payload }));
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const MusicFullscreenModal: React.FC = () => {
  const [payload, setPayload] = useState<MusicFullscreenPayload | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionId = 'fullscreen-music-player';

  useHideBottomNav('music-fullscreen-screen', Boolean(payload));

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.src = '';
      } catch {}
    }
    globalPlayback.pause(sessionId);
    setIsPlaying(false);
    setPayload((prev) => {
      prev?.onCloseCallback?.();
      return null;
    });
  }, []);

  useEffect(() => {
    const handleOpen = (e: Event) => {
      const detail = (e as CustomEvent<MusicFullscreenPayload>).detail;
      if (!detail) return;
      const finalUrl = detail.track?.audio_url || detail.audioUrl;
      if (!finalUrl) return;
      setCoverFailed(false);
      setCurrentTime(Math.max(0, Number(detail.startMs || 0) / 1000));
      setDuration(0);
      setIsMuted(false);
      setPayload(detail);
    };

    window.addEventListener('konecta-open-music-fullscreen', handleOpen);
    return () => window.removeEventListener('konecta-open-music-fullscreen', handleOpen);
  }, []);

  useEffect(() => {
    if (!payload) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePlayer();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [payload, closePlayer]);

  useEffect(() => {
    if (!payload) return;
    const audio = audioRef.current;
    const finalAudioUrl = payload.track?.audio_url || payload.audioUrl;
    if (!audio || !finalAudioUrl) return;

    const startSec = Math.max(0, Number(payload.startMs || 0) / 1000);
    const targetVolume = Math.max(0, Math.min(1, Number(payload.volume ?? 1)));

    audio.src = finalAudioUrl;
    audio.volume = targetVolume;
    audio.muted = false;
    try {
      audio.currentTime = startSec;
    } catch {}

    globalPlayback.play({
      id: sessionId,
      type: 'post_music',
      element: audio,
      onPause: () => setIsPlaying(false),
      onStop: () => {
        setIsPlaying(false);
      },
      metadata: {
        title: payload.title || payload.track?.title || 'Música',
        artist: payload.artist || payload.track?.artist || ''
      }
    });

    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));

    return () => {
      try {
        audio.pause();
      } catch {}
    };
  }, [payload]);

  useEffect(() => {
    const unsub = globalPlayback.subscribe((active) => {
      if (active?.id !== sessionId && isPlaying) {
        setIsPlaying(false);
      }
    });
    return () => unsub();
  }, [isPlaying]);

  if (!payload) return null;

  const title = payload.title || payload.track?.title || 'Música';
  const rawArtist = payload.artist || payload.track?.artist || '';
  const artist = rawArtist && rawArtist !== 'Desconhecido' && rawArtist !== title ? rawArtist : '';
  const rawCover = payload.track?.cover_url || payload.coverUrl || null;
  const coverSrc = rawCover ? cldImage(rawCover, { w: 720 }) || rawCover : null;

  const startSec = Math.max(0, Number(payload.startMs || 0) / 1000);
  const endMsVal = payload.endMs ?? (payload.track as any)?.music_end_ms ?? null;
  const explicitEndSec =
    endMsVal != null && Number(endMsVal) > Number(payload.startMs || 0)
      ? Number(endMsVal) / 1000
      : null;

  const maxTimelineSec = Math.max(
    startSec + 1,
    explicitEndSec ?? (duration > 0 ? duration : 30)
  );

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      globalPlayback.pause(sessionId);
    } else {
      globalPlayback.play({
        id: sessionId,
        type: 'post_music',
        element: audio,
        onPause: () => setIsPlaying(false),
        onStop: () => setIsPlaying(false),
        metadata: { title, artist }
      });
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = !isMuted;
    audio.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  const rewindTen = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(startSec, audio.currentTime - 10);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    const audio = audioRef.current;
    if (audio && Number.isFinite(next)) {
      audio.currentTime = next;
      setCurrentTime(next);
    }
  };

  const screen = (
    <div
      className="fixed inset-0 z-[10020] bg-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Reprodutor de música: ${title}`}
    >
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          const audio = e.currentTarget;
          if (explicitEndSec !== null && audio.currentTime >= explicitEndSec && !audio.paused) {
            audio.currentTime = startSec;
            setCurrentTime(startSec);
          } else {
            setCurrentTime(audio.currentTime);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          if (audioRef.current) {
            try {
              audioRef.current.currentTime = startSec;
              setCurrentTime(startSec);
            } catch {}
          }
        }}
      />

      {/* Top Navigation */}
      <header className="h-14 px-3 sm:px-6 border-b border-[#E4E6EB] flex items-center justify-between shrink-0 bg-white">
        <button
          type="button"
          onClick={closePlayer}
          aria-label="Voltar"
          className="inline-flex items-center gap-2 min-h-[44px] px-2 -ml-1 rounded-xl text-[#0B1F44] font-bold text-[15px] hover:bg-[#F0F2F5] transition-colors"
        >
          <ArrowLeft size={20} />
          <span>Música</span>
        </button>

        <button
          type="button"
          onClick={closePlayer}
          aria-label="Fechar"
          className="min-w-[44px] min-h-[44px] -mr-1 rounded-full hover:bg-[#F0F2F5] text-[#65676B] flex items-center justify-center transition-colors"
        >
          <X size={20} />
        </button>
      </header>

      {/* Main Single-Screen Player Stage */}
      <main className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-md flex flex-col items-center">
          {/* Responsive Cover Art */}
          <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-2xl overflow-hidden shadow-xl bg-gradient-to-br from-[#0B1F44] via-[#13336D] to-[#1877F2] flex items-center justify-center shrink-0">
            {coverSrc && !coverFailed ? (
              <img
                src={coverSrc}
                alt={title}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (rawCover && coverSrc !== rawCover) {
                    setCoverFailed(false);
                  } else {
                    setCoverFailed(true);
                  }
                }}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <Disc3
                size={84}
                className={`text-white/90 ${isPlaying ? 'animate-spin' : ''}`}
                style={{ animationDuration: '6s' }}
              />
            )}
          </div>

          {/* Track Metadata */}
          <div className="mt-6 text-center w-full space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B1F44] leading-tight break-words">
              {title}
            </h1>
            {artist && (
              <p className="text-sm sm:text-base font-medium text-[#65676B] truncate">
                {artist}
              </p>
            )}
            {explicitEndSec !== null && (
              <p className="text-xs text-[#1877F2] font-semibold pt-1 tabular-nums">
                Trecho selecionado · {formatSeconds(startSec)} – {formatSeconds(explicitEndSec)}
              </p>
            )}
          </div>

          {/* Progress Scrubber */}
          <div className="w-full mt-7 space-y-2">
            <input
              type="range"
              aria-label="Progresso da música"
              min={startSec}
              max={maxTimelineSec}
              step={0.1}
              value={Math.min(maxTimelineSec, Math.max(startSec, currentTime))}
              onChange={handleSeek}
              className="w-full accent-[#0B1F44] cursor-pointer h-1.5"
            />
            <div className="flex items-center justify-between text-xs font-semibold text-[#65676B] tabular-nums">
              <span>{formatSeconds(currentTime)}</span>
              <span>{formatSeconds(maxTimelineSec)}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="mt-6 flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={rewindTen}
              aria-label="Recuar 10 segundos"
              title="Recuar 10s"
              className="min-w-[48px] min-h-[48px] rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#0B1F44] flex items-center justify-center transition-colors"
            >
              <RotateCcw size={20} />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
              className="w-16 h-16 rounded-full bg-[#0B1F44] hover:bg-[#153570] text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
            >
              {isPlaying ? (
                <Pause size={26} fill="currentColor" />
              ) : (
                <Play size={26} fill="currentColor" className="ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
              title={isMuted ? 'Ativar som' : 'Silenciar'}
              className="min-w-[48px] min-h-[48px] rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#0B1F44] flex items-center justify-center transition-colors"
            >
              {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
          </div>
        </div>
      </main>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(screen, document.body) : screen;
};
