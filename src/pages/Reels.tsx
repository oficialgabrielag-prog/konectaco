import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Video,
  Plus,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Trash2,
  Send,
  X,
  Loader2,
  RefreshCw,
  ArrowUp
} from 'lucide-react';
import { d1Client } from '../lib/d1Client';
import { KonectaRealtimeService } from '../lib/realtime';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { useUI } from '../context/UIContext';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { UserBadge } from '../components/UserBadges';
import { cldVideoPoster } from '../lib/cloudinary';

interface ReelsPageProps {
  user: any;
  initialReels?: any[];
  initialReelId?: string | null;
  onOpenAuth: () => void;
  onOpenCreateReel: () => void;
  onSelectUser?: (userId: string) => void;
}

interface ReelCardProps {
  reel: any;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  currentUser: any;
  onToggleLike: (reel: any) => void;
  onToggleSave: (reel: any) => void;
  onOpenComments: (reel: any) => void;
  onShare: (reel: any) => void;
  onDelete: (reel: any) => void;
  onSelectUser?: (userId: string) => void;
}

const ReelPlayerCard: React.FC<ReelCardProps> = ({
  reel,
  isActive,
  isMuted,
  onToggleMute,
  currentUser,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onShare,
  onDelete,
  onSelectUser,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const sessionId = `reel-${reel.id}`;

  const musicTrack = reel?.music_info?.track || null;
  const musicSettings = reel?.music_info?.settings || {};
  const musicAudioUrl = musicTrack?.audio_url || null;
  const startSec = Math.max(0, Number(musicSettings?.startMs || 0) / 1000);
  const endSec =
    musicSettings?.endMs && Number(musicSettings.endMs) > Number(musicSettings.startMs || 0)
      ? Number(musicSettings.endMs) / 1000
      : null;
  const targetMusicVolume = Math.max(
    0,
    Math.min(1, Number.isFinite(Number(musicSettings?.musicVolume)) ? Number(musicSettings.musicVolume) : 0.85)
  );
  const targetOriginalVolume = Math.max(
    0,
    Math.min(1, Number.isFinite(Number(musicSettings?.originalVolume)) ? Number(musicSettings.originalVolume) : (musicAudioUrl ? 0.25 : 1))
  );

  const stopBoth = useCallback(() => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (musicAudioRef.current && !musicAudioRef.current.paused) {
      musicAudioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(async () => {
    const vid = videoRef.current;
    const aud = musicAudioRef.current;
    if (!vid) return;

    globalPlayback.play({
      id: sessionId,
      type: 'reel_video',
      element: aud || vid,
      onPause: () => stopBoth(),
      onStop: () => {
        stopBoth();
        try {
          vid.currentTime = 0;
          if (aud) aud.currentTime = startSec;
        } catch {}
      },
      metadata: {
        title: musicTrack?.title || reel.caption || 'Reel KONECTA',
        artist: musicTrack?.artist,
      },
    });

    vid.muted = isMuted || (Boolean(musicAudioUrl) && targetOriginalVolume <= 0.02);
    vid.volume = targetOriginalVolume;

    try {
      await vid.play();
      setIsPlaying(true);
    } catch {
      // Browser autoplay restriction fallback: retry muted video
      vid.muted = true;
      try {
        await vid.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }

    if (aud && musicAudioUrl) {
      aud.muted = isMuted;
      aud.volume = targetMusicVolume;
      if (aud.currentTime < startSec || (endSec && aud.currentTime >= endSec - 0.1)) {
        try {
          aud.currentTime = startSec;
        } catch {}
      }
      if (!isMuted) {
        aud.play().catch(() => {});
      }
    }
  }, [sessionId, stopBoth, isMuted, musicAudioUrl, targetOriginalVolume, targetMusicVolume, startSec, endSec, musicTrack, reel.caption]);

  // Synchronize visibility activation & immediate cleanup when scrolling away
  useEffect(() => {
    if (isActive) {
      void startPlayback();
    } else {
      stopBoth();
      if (globalPlayback.isPlaying(sessionId)) {
        globalPlayback.pause(sessionId);
      }
    }
  }, [isActive, startPlayback, stopBoth, sessionId]);

  // Sync mute state immediately
  useEffect(() => {
    const vid = videoRef.current;
    const aud = musicAudioRef.current;
    if (vid) {
      vid.muted = isMuted || (Boolean(musicAudioUrl) && targetOriginalVolume <= 0.02);
      vid.volume = targetOriginalVolume;
    }
    if (aud && musicAudioUrl) {
      aud.muted = isMuted;
      aud.volume = targetMusicVolume;
      if (!isMuted && isActive && isPlaying && aud.paused) {
        try {
          if (aud.currentTime < startSec) aud.currentTime = startSec;
        } catch {}
        aud.play().catch(() => {});
      } else if (isMuted && !aud.paused) {
        aud.pause();
      }
    }
  }, [isMuted, isActive, isPlaying, musicAudioUrl, targetOriginalVolume, targetMusicVolume, startSec]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (videoRef.current) {
        try {
          videoRef.current.pause();
          videoRef.current.src = '';
        } catch {}
      }
      if (musicAudioRef.current) {
        try {
          musicAudioRef.current.pause();
          musicAudioRef.current.src = '';
        } catch {}
      }
      if (globalPlayback.isPlaying(sessionId)) {
        globalPlayback.stopAll();
      }
    };
  }, [sessionId]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (!vid.paused) {
      stopBoth();
      globalPlayback.pause(sessionId);
    } else {
      void startPlayback();
    }
  };

  const author = reel.profiles || {};
  const authorId = reel.author_id || author.user_id || author.id;
  const authorName = author.display_name || author.full_name || author.username || 'Criador Konecta';
  const poster = reel.thumbnail_url || (reel.video_url ? cldVideoPoster(reel.video_url, 540) : undefined);
  const canDelete = currentUser && (currentUser.id === authorId || currentUser.role === 'admin');

  return (
    <article
      data-reel-id={reel.id}
      className="relative w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden bg-black shadow-xl border border-slate-800 aspect-[9/15] sm:aspect-[9/16] flex items-center justify-center"
    >
      {musicAudioUrl && (
        <audio
          ref={musicAudioRef}
          src={musicAudioUrl}
          preload="auto"
          playsInline
          onTimeUpdate={(e) => {
            const aud = e.currentTarget;
            if (endSec !== null && aud.currentTime >= endSec - 0.08 && !aud.paused) {
              aud.currentTime = startSec;
            }
          }}
          onEnded={() => {
            if (musicAudioRef.current && isActive && isPlaying) {
              try {
                musicAudioRef.current.currentTime = startSec;
                void musicAudioRef.current.play();
              } catch {}
            }
          }}
        />
      )}

      {!videoError && reel.video_url ? (
        <video
          ref={videoRef}
          src={reel.video_url}
          poster={poster}
          playsInline
          loop
          preload="metadata"
          onClick={togglePlayPause}
          onEnded={() => {
            if (musicAudioRef.current) {
              try {
                musicAudioRef.current.currentTime = startSec;
              } catch {}
            }
          }}
          onError={() => setVideoError(true)}
          className="w-full h-full object-cover cursor-pointer"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center text-white/75 p-6 text-center gap-2 bg-slate-950">
          <Video size={32} className="text-[#1877F2]" />
          <p className="text-xs">Não foi possível reproduzir este vídeo.</p>
        </div>
      )}

      {/* Gradient overlays */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent" />

      {/* Center play state flash when paused */}
      {!isPlaying && !videoError && (
        <button
          type="button"
          onClick={togglePlayPause}
          aria-label="Reproduzir Reel"
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center hover:scale-105 transition-transform"
        >
          <Play size={24} fill="currentColor" className="ml-0.5" />
        </button>
      )}

      {/* Top Controls */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {reel.status === 'review' && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow-xs">
              Em revisão pela moderação
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlayPause();
            }}
            aria-label={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
            className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Ativar som' : 'Silenciar som'}
            className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs"
          >
            {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(reel);
              }}
              aria-label="Eliminar Reel"
              className="w-9 h-9 rounded-full bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center backdrop-blur-xs"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Right Action Rail */}
      <div className="absolute right-3 bottom-5 flex flex-col items-center gap-4 text-white">
        <button
          type="button"
          onClick={() => onToggleLike(reel)}
          className="flex flex-col items-center gap-1 group"
          aria-label="Gostar"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xs transition-colors ${
              reel.is_liked ? 'bg-red-500 text-white' : 'bg-black/45 hover:bg-black/65 text-white'
            }`}
          >
            <Heart size={20} fill={reel.is_liked ? 'currentColor' : 'none'} />
          </span>
          <span className="text-[11px] font-bold tabular-nums">{reel.likes_count || 0}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(reel)}
          className="flex flex-col items-center gap-1"
          aria-label="Comentários"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs">
            <MessageCircle size={20} />
          </span>
          <span className="text-[11px] font-bold tabular-nums">{reel.comments_count || 0}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(reel)}
          className="flex flex-col items-center gap-1"
          aria-label="Guardar"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-xs transition-colors ${
              reel.is_saved ? 'bg-[#1877F2] text-white' : 'bg-black/45 hover:bg-black/65 text-white'
            }`}
          >
            <Bookmark size={20} fill={reel.is_saved ? 'currentColor' : 'none'} />
          </span>
          <span className="text-[11px] font-bold tabular-nums">{reel.saves_count || 0}</span>
        </button>

        <button
          type="button"
          onClick={() => onShare(reel)}
          className="flex flex-col items-center gap-1"
          aria-label="Partilhar"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs">
            <Share2 size={19} />
          </span>
          <span className="text-[11px] font-bold tabular-nums">{reel.shares_count || 0}</span>
        </button>
      </div>

      {/* Bottom Left Author, Caption & Discrete Music Badge */}
      <div className="absolute left-3.5 right-16 bottom-4 text-white space-y-2">
        <div
          onClick={() => authorId && onSelectUser?.(authorId)}
          className="inline-flex items-center gap-2.5 cursor-pointer max-w-full"
        >
          <StoryRingAvatar
            userId={authorId}
            avatarUrl={author.avatar_url}
            name={authorName}
            sizeClass="w-9 h-9"
            imageSize={40}
            fallbackTextClass="text-xs font-bold text-[#1877F2] bg-white"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold text-white truncate">{authorName}</span>
              <UserBadge profile={author} size="xs" />
            </div>
            {author.username && (
              <span className="text-[11px] text-white/75 block truncate">@{author.username}</span>
            )}
          </div>
        </div>

        {reel.caption && (
          <p className="text-xs sm:text-sm text-white/95 leading-snug line-clamp-3">
            {reel.caption}
          </p>
        )}

        {/* Discrete KONECTA Blue Music Indicator (no audio progress bar/controls) */}
        {musicTrack?.title && (
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1877F2]/90 text-white text-xs font-semibold max-w-full shadow-xs backdrop-blur-xs">
              <span className="shrink-0">♫</span>
              <span className="truncate">
                {musicTrack.title}
                {musicTrack.artist && musicTrack.artist !== musicTrack.title ? ` · ${musicTrack.artist}` : ''}
              </span>
            </span>
          </div>
        )}
      </div>
    </article>
  );
};

export const Reels: React.FC<ReelsPageProps> = ({
  user,
  initialReels = [],
  initialReelId = null,
  onOpenAuth,
  onOpenCreateReel,
  onSelectUser,
}) => {
  const { showToast, openShareSheet } = useUI();
  const [reels, setReels] = useState<any[]>(initialReels);
  const [loading, setLoading] = useState(initialReels.length === 0);
  const [activeReelId, setActiveReelId] = useState<string | null>(initialReelId || initialReels[0]?.id || null);
  const [isMuted, setIsMuted] = useState(false);

  // Comments Drawer
  const [commentsReel, setCommentsReel] = useState<any | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);

  const loadReels = useCallback(async () => {
    setLoading((prev) => prev && reels.length === 0);
    try {
      const res = await d1Client.reels.list(40);
      const list = res?.data?.data || res?.data || [];
      setReels(list);
      if (initialReelId && list.some((r: any) => r.id === initialReelId)) {
        setActiveReelId(initialReelId);
      } else if (list.length > 0 && (!activeReelId || !list.some((r: any) => r.id === activeReelId))) {
        setActiveReelId(list[0].id);
      }
    } catch {
      // keep existing reels
    } finally {
      setLoading(false);
    }
  }, [initialReelId]);

  useEffect(() => {
    void loadReels();

    const handleReelsUpdated = () => {
      void loadReels();
    };
    const unsubReels = KonectaRealtimeService.subscribe('reels', handleReelsUpdated);
    const unsubMusic = KonectaRealtimeService.subscribe('reel_music_uses', handleReelsUpdated);
    window.addEventListener('konecta-reels-updated', handleReelsUpdated);

    return () => {
      unsubReels();
      unsubMusic();
      window.removeEventListener('konecta-reels-updated', handleReelsUpdated);
      globalPlayback.stopAll();
    };
  }, [loadReels]);

  // Scroll to deep-linked Reel when loaded
  useEffect(() => {
    if (!initialReelId || reels.length === 0) return;
    setActiveReelId(initialReelId);
    const el = feedRef.current?.querySelector(`[data-reel-id="${CSS.escape(initialReelId)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [initialReelId, reels.length]);

  // Smart visibility detection (IntersectionObserver): only the visible Reel plays
  useEffect(() => {
    const rootEl = feedRef.current;
    if (!rootEl || typeof IntersectionObserver === 'undefined' || reels.length === 0) return;

    const cards = Array.from(rootEl.querySelectorAll('[data-reel-id]'));
    if (cards.length === 0) return;

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const rid = entry.target.getAttribute('data-reel-id');
          if (!rid) continue;
          ratios.set(rid, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let bestId: string | null = null;
        let bestRatio = 0.45;
        ratios.forEach((ratio, rid) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = rid;
          }
        });

        if (bestId) {
          setActiveReelId((prev) => (prev === bestId ? prev : bestId));
        }
      },
      { threshold: [0.15, 0.45, 0.65, 0.85] }
    );

    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [reels]);

  const handleToggleLike = async (reel: any) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const wasLiked = Boolean(reel.is_liked);
    setReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? {
              ...r,
              is_liked: !wasLiked,
              likes_count: wasLiked ? Math.max(0, (r.likes_count || 1) - 1) : (r.likes_count || 0) + 1,
            }
          : r
      )
    );
    await d1Client.reels.toggleReaction(reel.id, wasLiked);
  };

  const handleToggleSave = async (reel: any) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const wasSaved = Boolean(reel.is_saved);
    setReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? {
              ...r,
              is_saved: !wasSaved,
              saves_count: wasSaved ? Math.max(0, (r.saves_count || 1) - 1) : (r.saves_count || 0) + 1,
            }
          : r
      )
    );
    await d1Client.reels.toggleSave(reel.id, wasSaved);
    window.dispatchEvent(new CustomEvent('konecta-favorites-updated'));
  };

  const handleOpenComments = async (reel: any) => {
    setCommentsReel(reel);
    setLoadingComments(true);
    setComments([]);
    try {
      const res = await d1Client.reels.getComments(reel.id);
      setComments(res?.data?.data || res?.data || []);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!commentsReel || !commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      const res = await d1Client.reels.addComment(commentsReel.id, commentText.trim());
      if (res?.error) {
        showToast(res.error.message || 'Não foi possível comentar.', 'error');
        return;
      }
      const created = res?.data?.data || res?.data;
      setCommentText('');
      setComments((prev) => [
        ...prev,
        {
          ...created,
          content: created?.body || commentText.trim(),
          profiles: {
            full_name: user.user_metadata?.full_name || 'Membro Konecta',
            avatar_url: user.user_metadata?.avatar_url,
          },
        },
      ]);
      setReels((prev) =>
        prev.map((r) =>
          r.id === commentsReel.id ? { ...r, comments_count: (r.comments_count || 0) + 1 } : r
        )
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteReel = async (reel: any) => {
    const res = await d1Client.reels.delete(reel.id);
    if (res?.success) {
      showToast('Reel eliminado com sucesso.', 'success');
      setReels((prev) => prev.filter((r) => r.id !== reel.id));
      globalPlayback.stopAll();
    } else {
      showToast(res?.error || 'Não foi possível eliminar o Reel.', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
            <Video size={20} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1C1E21]">Reels KONECTA</h1>
            <p className="text-xs text-[#65676B]">Vídeos curtos com música sincronizada da comunidade</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReels()}
            className="p-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#1C1E21]"
            title="Atualizar Reels"
          >
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!user) {
                onOpenAuth();
                return;
              }
              onOpenCreateReel();
            }}
            className="px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#0866D1] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
          >
            <Plus size={16} />
            <span>Publicar Reel</span>
          </button>
        </div>
      </div>

      {/* Feed */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-2">
          <Loader2 size={28} className="animate-spin text-[#1877F2]" />
          <p className="text-xs text-[#65676B]">A carregar Reels...</p>
        </div>
      ) : reels.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E6EB] p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center mx-auto">
            <Video size={26} />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#1C1E21]">Ainda não há Reels publicados</h2>
            <p className="text-xs text-[#65676B] max-w-sm mx-auto">
              Sê o primeiro a partilhar um vídeo curto com música da biblioteca KONECTA.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (user ? onOpenCreateReel() : onOpenAuth())}
            className="px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#0866D1] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={16} /> Publicar Primeiro Reel
          </button>
        </div>
      ) : (
        <div ref={feedRef} className="space-y-6 pb-8">
          {reels.map((reel) => (
            <ReelPlayerCard
              key={reel.id}
              reel={reel}
              isActive={activeReelId === reel.id}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              currentUser={user}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onOpenComments={handleOpenComments}
              onShare={(r) =>
                openShareSheet({
                  targetId: r.id,
                  targetType: 'reel',
                  title: r.caption || 'Reel KONECTA',
                  authorName: r.profiles?.display_name || r.profiles?.full_name || 'Criador Konecta',
                  videoUrl: r.video_url,
                  thumbnail: r.thumbnail_url,
                })
              }
              onDelete={handleDeleteReel}
              onSelectUser={onSelectUser}
            />
          ))}

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E4E6EB] text-xs font-semibold text-[#1877F2] hover:bg-[#F0F2F5]"
            >
              <ArrowUp size={14} /> Voltar ao topo
            </button>
          </div>
        </div>
      )}

      {/* Comments Drawer */}
      {commentsReel && (
        <div
          className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCommentsReel(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E4E6EB] shadow-2xl flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#E4E6EB] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1C1E21]">
                Comentários ({commentsReel.comments_count || comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setCommentsReel(null)}
                className="w-8 h-8 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#65676B]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingComments ? (
                <div className="py-8 text-center">
                  <Loader2 size={20} className="animate-spin mx-auto text-[#1877F2]" />
                </div>
              ) : comments.length === 0 ? (
                <p className="text-xs text-center text-[#65676B] py-8">
                  Ainda sem comentários. Sê o primeiro a comentar!
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 text-xs">
                    <div className="w-8 h-8 rounded-full bg-[#E7F3FF] text-[#1877F2] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                      {c.profiles?.avatar_url ? (
                        <img src={c.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        (c.profiles?.full_name || 'M').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="bg-[#F0F2F5] rounded-xl px-3 py-2 flex-1">
                      <span className="font-bold text-[#1C1E21] block">
                        {c.profiles?.full_name || 'Membro Konecta'}
                      </span>
                      <p className="text-[#1C1E21] mt-0.5">{c.content || c.body}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="p-3 border-t border-[#E4E6EB] flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Escrever um comentário..."
                className="flex-1 px-3.5 py-2 rounded-full bg-[#F0F2F5] text-xs outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center disabled:opacity-50"
              >
                {submittingComment ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
