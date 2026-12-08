import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Story, Profile } from '../types';
import { cldAvatar, cldImage } from '../lib/cloudinary';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { openMusicFullscreen } from './MusicFullscreenModal';
import { d1Client } from '../lib/d1Client';
import { useUI, useHideBottomNav } from '../context/UIContext';
import { getPublicAppUrl } from '../lib/share';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Heart,
  Send,
  Share2,
  MessageCircle,
  Loader2,
  Check,
  Eye,
  Play,
  Pause
} from 'lucide-react';

interface StoryViewerModalProps {
  stories: Story[];
  initialIndex?: number;
  currentUser?: any;
  onClose: () => void;
  onSelectUser?: (userId: string) => void;
  onOpenAuth?: () => void;
  onOpenChatWithUser?: (profile: Profile) => void;
}

const STORY_DURATION_MS = 40000;

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex = 0,
  currentUser,
  onClose,
  onSelectUser,
  onOpenAuth,
  onOpenChatWithUser
}) => {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.max(0, Math.min(Math.max(0, stories.length - 1), initialIndex))
  );
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0); // 0 to 100
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [sendingLike, setSendingLike] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Author Views Modal State
  const [showViewsModal, setShowViewsModal] = useState(false);
  const [storyViewers, setStoryViewers] = useState<any[]>([]);
  const [loadingViews, setLoadingViews] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timerRef = useRef<any>(null);
  const startTimeRef = useRef<number>(Date.now());
  const pausedAtRef = useRef<number>(0);
  const accumulatedPausedMsRef = useRef<number>(0);

  const { openShareSheet, showToast } = useUI();
  useHideBottomNav('global-story-viewer', stories.length > 0);

  const story = stories[currentIndex] || null;
  const storyAudioRef = useRef<HTMLAudioElement | null>(null);

  // Reprodução de música do Story sincronizada com o conteúdo e parando ao fechar/trocar
  useEffect(() => {
    const audioUrl = story?.music_track?.audio_url;
    if (!audioUrl) {
      if (storyAudioRef.current) {
        try {
          storyAudioRef.current.pause();
          storyAudioRef.current.src = '';
        } catch {}
      }
      return;
    }

    if (!storyAudioRef.current) {
      storyAudioRef.current = new Audio();
    }
    const audio = storyAudioRef.current;
    audio.src = audioUrl;
    audio.loop = true;
    audio.volume = Math.max(0, Math.min(1, story?.music_volume ?? 1));
    const startSec = Math.max(0, (story?.music_start_ms || 0) / 1000);
    const endSec = story?.music_end_ms && story.music_end_ms > (story?.music_start_ms || 0)
      ? story.music_end_ms / 1000
      : null;
    try {
      audio.currentTime = startSec;
    } catch {}

    const handleTimeUpdate = () => {
      if (endSec && audio.currentTime >= endSec) {
        try {
          audio.currentTime = startSec;
          if (!isPaused && !showViewsModal) void audio.play().catch(() => {});
        } catch {}
      }
    };
    audio.addEventListener('timeupdate', handleTimeUpdate);

    // Regista no Gestor Central Global para que qualquer outro som anterior pare imediatamente
    globalPlayback.play({
      id: `story-${story.id}`,
      type: 'story_music',
      element: audio,
      onPause: () => {
        try { audio.pause(); } catch {}
      },
      onStop: () => {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {}
      },
      metadata: {
        title: story.music_track?.title,
        artist: story.music_track?.artist,
        storyId: story.id,
      },
    });

    if (!isPaused && !showViewsModal) {
      audio.play().catch(() => {});
    }

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      try {
        audio.pause();
      } catch {}
      globalPlayback.pause(`story-${story.id}`);
    };
  }, [story?.id, story?.music_track?.audio_url]);

  // Sincroniza pausa do story com a música
  useEffect(() => {
    const audio = storyAudioRef.current;
    if (!audio || !story?.music_track?.audio_url) return;
    if (isPaused || showViewsModal) {
      try { audio.pause(); } catch {}
    } else {
      audio.play().catch(() => {});
    }
  }, [isPaused, showViewsModal, story?.music_track?.audio_url]);

  // Garante paragem imediata de qualquer reprodução de áudio ao fechar ou desmontar
  useEffect(() => {
    return () => {
      if (storyAudioRef.current) {
        try {
          storyAudioRef.current.pause();
          storyAudioRef.current.src = '';
          storyAudioRef.current = null;
        } catch {}
      }
      globalPlayback.stopAll();
    };
  }, []);

  // Record view on story change
  useEffect(() => {
    if (story?.id) {
      void d1Client.stories.recordView(story.id);
    }
  }, [story?.id]);

  // Reset timer on story index change
  useEffect(() => {
    setProgress(0);
    setIsPaused(false);
    accumulatedPausedMsRef.current = 0;
    startTimeRef.current = Date.now();
  }, [currentIndex]);

  const goPrev = useCallback(() => {
    if (stories.length <= 1) return;
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : stories.length - 1));
  }, [stories.length]);

  const goNext = useCallback(() => {
    if (stories.length <= 1) return;
    setCurrentIndex((prev) => (prev < stories.length - 1 ? prev + 1 : 0));
  }, [stories.length]);

  // Main Progress Timer & Auto-Advance
  useEffect(() => {
    if (!story || isPaused || showViewsModal) return;

    const interval = 50;
    const updateProgress = () => {
      const now = Date.now();
      const elapsed = now - startTimeRef.current - accumulatedPausedMsRef.current;
      const pct = Math.min(100, (elapsed / STORY_DURATION_MS) * 100);
      setProgress(pct);

      if (pct >= 100) {
        if (currentIndex < stories.length - 1) {
          setCurrentIndex((prev) => prev + 1);
        } else {
          onClose();
        }
      }
    };

    timerRef.current = setInterval(updateProgress, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [story, isPaused, showViewsModal, currentIndex, stories.length, onClose]);

  // Handle Pause / Resume
  const handlePauseStart = () => {
    if (isPaused) return;
    setIsPaused(true);
    pausedAtRef.current = Date.now();
    if (videoRef.current) videoRef.current.pause();
  };

  const handlePauseEnd = () => {
    if (!isPaused) return;
    setIsPaused(false);
    const pauseDuration = Date.now() - pausedAtRef.current;
    accumulatedPausedMsRef.current += pauseDuration;
    if (videoRef.current) void videoRef.current.play().catch(() => {});
  };

  // Load viewers if own story
  useEffect(() => {
    if (showViewsModal && story?.id) {
      setLoadingViews(true);
      d1Client.stories.getViews(story.id)
        .then((res: any) => {
          setStoryViewers(res?.data?.data || res?.data || []);
        })
        .catch(() => {})
        .finally(() => setLoadingViews(false));
    }
  }, [showViewsModal, story?.id]);

  if (!story) return null;

  const authorId = story.author_id || story.profiles?.user_id || story.profiles?.id || '';
  const authorName =
    story.profiles?.full_name || story.profiles?.display_name || story.profiles?.username || 'Membro Konecta';
  const avatarUrl = story.profiles?.avatar_url;
  const provinceText = story.profiles?.province || 'Angola';
  const isOwnStory = Boolean(currentUser?.id && authorId && currentUser.id === authorId);
  const isLiked = Boolean(likedMap[story.id]);

  let timeLabel = 'Agora';
  try {
    if (story.created_at) {
      timeLabel = formatDistanceToNow(new Date(story.created_at), { addSuffix: true, locale: ptBR });
    }
  } catch {}

  const directStoryUrl = `${getPublicAppUrl()}/s/${story.id}`;

  const handleToggleAdoro = async () => {
    if (!currentUser) {
      onClose();
      onOpenAuth?.();
      return;
    }
    const nextLiked = !isLiked;
    setLikedMap((prev) => ({ ...prev, [story.id]: nextLiked }));

    if (isOwnStory) {
      showToast('Adoraste o teu story!', 'success');
      return;
    }

    setSendingLike(true);
    try {
      const convRes = await d1Client.messages.startConversation(authorId);
      const conv = convRes?.data?.data || convRes?.data;
      if (conv?.id) {
        const body = `❤️ Adorou o teu story\n${directStoryUrl}`;
        await d1Client.messages.sendMessage(conv.id, body, story.photo_url || undefined, undefined, 'text');
        showToast(`Adoro enviado no chat para ${authorName}!`, 'success');
      }
    } catch {
      showToast('Reação registada!', 'success');
    } finally {
      setSendingLike(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onClose();
      onOpenAuth?.();
      return;
    }
    const text = replyText.trim();
    if (!text || sendingReply || !authorId || isOwnStory) return;

    setSendingReply(true);
    try {
      const convRes = await d1Client.messages.startConversation(authorId);
      const conv = convRes?.data?.data || convRes?.data;
      if (conv?.id) {
        const body = `💬 Resposta ao story: "${text}"\n${directStoryUrl}`;
        await d1Client.messages.sendMessage(conv.id, body, story.photo_url || undefined, undefined, 'text');
        setReplyText('');
        showToast(`Resposta enviada no chat para ${authorName}!`, 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível enviar a resposta.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleShare = () => {
    openShareSheet({
      targetId: story.id,
      targetType: 'story',
      title: story.caption ? story.caption.slice(0, 60) : `Story de ${authorName}`,
      authorName,
      thumbnail: story.photo_url || undefined
    });
  };

  const isVideoUrl = (url?: string | null) => {
    if (!url || typeof url !== 'string') return false;
    return /\.(mp4|mov|webm)($|\?)/i.test(url) || url.includes('/video/');
  };

  const videoUrl = isVideoUrl(story.photo_url) ? story.photo_url : (story as any).video_url;

  return (
    <AnimatePresence>
      <div
        onClick={onClose}
        className="fixed inset-0 z-[100] bg-black flex items-center justify-center p-0 sm:p-6"
      >
        <motion.div
          key={story.id}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={handlePauseStart}
          onPointerUp={handlePauseEnd}
          onPointerCancel={handlePauseEnd}
          onTouchStart={handlePauseStart}
          onTouchEnd={handlePauseEnd}
          className="relative w-full max-w-md h-[88vh] max-h-[760px] bg-gradient-to-br from-[#1877F2] via-[#123B83] to-[#0B1F44] rounded-2xl overflow-hidden shadow-2xl flex flex-col justify-between select-none"
        >
          {/* Media background: Photo or Video */}
          {videoUrl ? (
            <video
              ref={videoRef}
              src={videoUrl}
              autoPlay
              loop
              playsInline
              muted={false}
              className="absolute inset-0 w-full h-full object-cover"
              onPlay={(e) => {
                globalPlayback.play({
                  id: `story-video-${story.id}`,
                  type: 'post_video',
                  element: e.currentTarget,
                  onPause: () => {
                    try { e.currentTarget.pause(); } catch {}
                  },
                });
              }}
            />
          ) : story.photo_url ? (
            <img
              src={cldImage(story.photo_url, { w: 1080 }) || story.photo_url}
              alt={authorName}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
              {story.caption && (
                <p className="text-xl sm:text-2xl font-bold text-white leading-snug drop-shadow whitespace-pre-wrap">
                  {story.caption}
                </p>
              )}
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />

          {/* Top Bar: Segmented Progress + Author + Close */}
          <div className="relative z-10 p-4 space-y-2.5">
            {stories.length > 1 && (
              <div className="flex gap-1">
                {stories.map((st, idx) => {
                  let fillPct = 0;
                  if (idx < currentIndex) fillPct = 100;
                  else if (idx === currentIndex) fillPct = progress;
                  return (
                    <div key={st.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-white transition-all duration-75"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (authorId) {
                    onClose();
                    onSelectUser?.(authorId);
                  }
                }}
                className="flex items-center gap-2.5 text-left min-w-0"
              >
                <div className="w-10 h-10 rounded-full p-[2px] bg-[conic-gradient(#f9a825,#ff315f,#a400ed,#1877ed,#f9a825)] shrink-0">
                  <div className="w-full h-full rounded-full overflow-hidden border-2 border-white bg-white">
                    {avatarUrl ? (
                      <img src={cldAvatar(avatarUrl, 56)} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#1877F2] font-bold text-xs">
                        {authorName.charAt(0)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white leading-tight truncate">{authorName}</p>
                  <p className="text-[11px] text-white/85 truncate">
                    {provinceText} · {timeLabel}
                  </p>
                  {story.music_track && (
                    <span className="text-[11px] text-[#60A5FA] font-medium flex items-center gap-1 truncate mt-0.5">
                      <span className="font-bold text-xs">♫</span>
                      <span className="truncate">{story.music_track.title}</span>
                    </span>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isOwnStory && authorId && onOpenChatWithUser && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetProfile: Profile = story.profiles || {
                        id: authorId,
                        user_id: authorId,
                        full_name: authorName,
                        display_name: authorName,
                        avatar_url: avatarUrl || undefined,
                        province: provinceText
                      };
                      onClose();
                      onOpenChatWithUser(targetProfile);
                    }}
                    className="h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xs transition-colors"
                  >
                    <MessageCircle size={14} />
                    <span className="hidden sm:inline">Chat</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/75"
                  aria-label="Fechar story"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
          </div>

          {/* Left / Right Tap zones */}
          <div className="absolute inset-y-20 inset-x-0 flex justify-between pointer-events-none z-10 px-2">
            <button
              type="button"
              onClick={goPrev}
              className="pointer-events-auto w-12 h-full flex items-center justify-start text-white/40 hover:text-white transition-colors"
              aria-label="Story anterior"
            >
              <ChevronLeft size={28} />
            </button>
            <button
              type="button"
              onClick={goNext}
              className="pointer-events-auto w-12 h-full flex items-center justify-end text-white/40 hover:text-white transition-colors"
              aria-label="Próximo story"
            >
              <ChevronRight size={28} />
            </button>
          </div>

          {/* Bottom Stack: Caption + Music + Author Views Bar + Reactions/Reply */}
          <div className="relative z-20 space-y-2 p-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
            {story.photo_url && story.caption && (
              <p className="px-1 text-sm text-white line-clamp-3 leading-snug drop-shadow">
                {story.caption}
              </p>
            )}

            {story.music_track && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPaused(true);
                  if (storyAudioRef.current && !storyAudioRef.current.paused) {
                    storyAudioRef.current.pause();
                  }
                  openMusicFullscreen({
                    track: story.music_track,
                    audioUrl: story.music_track?.audio_url,
                    title: story.music_track?.title,
                    artist: story.music_track?.artist,
                    coverUrl: story.music_track?.cover_url || story.photo_url || null,
                    startMs: story.music_start_ms,
                    endMs: story.music_end_ms,
                    onCloseCallback: () => setIsPaused(false)
                  });
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white text-xs font-medium border border-white/20 select-none shadow-xs transition-colors"
              >
                <span className="text-[#60A5FA] font-bold text-sm leading-none">♫</span>
                <span className="truncate max-w-[240px]">{story.music_track.title}</span>
              </button>
            )}

            {/* Author Views Bar (Only for owner) */}
            {isOwnStory && (
              <button
                type="button"
                onClick={() => setShowViewsModal(true)}
                className="w-full py-2 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold flex items-center justify-between backdrop-blur-xs transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Eye size={16} className="text-white/90" />
                  <span>Visualizações do Story</span>
                </div>
                <span className="bg-white/20 px-2 py-0.5 rounded-full text-[11px] font-bold">
                  {storyViewers.length > 0 ? storyViewers.length : 'Ver lista'}
                </span>
              </button>
            )}

            {/* Footer Interactive Row: Exclusive ❤️ Adoro + Reply / Share */}
            <div className="flex items-center gap-2">
              {!isOwnStory ? (
                <form onSubmit={handleSendReply} className="flex-1 flex items-center gap-1.5 min-w-0">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Responder a ${authorName.split(' ')[0]} no chat...`}
                    className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-white/15 border border-white/25 text-white placeholder:text-white/70 text-xs outline-none focus:bg-white/20 backdrop-blur-xs"
                  />
                  {replyText.trim() && (
                    <button
                      type="submit"
                      disabled={sendingReply}
                      className="w-10 h-10 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0 transition-colors"
                      aria-label="Enviar resposta"
                    >
                      {sendingReply ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                  )}
                </form>
              ) : (
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex-1 h-10 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold flex items-center justify-center gap-2 backdrop-blur-xs transition-colors"
                >
                  <Share2 size={15} />
                  <span>Partilhar ligação direta</span>
                </button>
              )}

              {/* Exclusive ❤️ Adoro Button (No separate Like) */}
              <button
                type="button"
                onClick={handleToggleAdoro}
                disabled={sendingLike}
                aria-label="Adoro"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0 backdrop-blur-xs border ${
                  isLiked
                    ? 'bg-[#E41E3F] border-[#E41E3F] text-white shadow-md'
                    : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                }`}
                title="Adoro"
              >
                {sendingLike ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Heart size={19} fill={isLiked ? 'currentColor' : 'none'} className="text-[#E41E3F] fill-[#E41E3F] transition-transform" />
                )}
              </button>

              {!isOwnStory && (
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Partilhar"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 backdrop-blur-xs transition-colors"
                >
                  <Share2 size={17} />
                </button>
              )}
            </div>
          </div>
        </motion.div>

        {/* Author Views Modal Bottom Sheet */}
        {showViewsModal && (
          <div
            onClick={() => setShowViewsModal(false)}
            className="fixed inset-0 z-[100] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            >
              <div className="px-5 py-4 border-b border-[#E4E6EB] flex items-center justify-between bg-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
                    <Eye size={17} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#1C1E21]">Visualizações</h3>
                    <p className="text-xs text-[#65676B]">{storyViewers.length} pessoas visualizaram este story</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewsModal(false)}
                  className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#65676B] flex items-center justify-center transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-3 flex-1">
                {loadingViews ? (
                  <div className="py-12 flex justify-center">
                    <Loader2 size={26} className="animate-spin text-[#1877F2]" />
                  </div>
                ) : storyViewers.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#65676B]">
                    Ainda ninguém visualizou este story.
                  </div>
                ) : (
                  storyViewers.map((v: any) => {
                    const prof = v.profile || {};
                    const name = prof.full_name || prof.display_name || 'Membro Konecta';
                    const username = prof.username || name.toLowerCase().replace(/\s+/g, '');
                    const timeAgo = formatDistanceToNow(new Date(v.viewed_at), { addSuffix: true, locale: ptBR });
                    return (
                      <div
                        key={v.viewer_id}
                        onClick={() => {
                          setShowViewsModal(false);
                          onClose();
                          onSelectUser?.(v.viewer_id);
                        }}
                        className="flex items-center justify-between p-3 rounded-xl hover:bg-[#F0F2F5] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full overflow-hidden bg-[#E7F3FF] border border-[#E4E6EB] shrink-0">
                            {prof.avatar_url ? (
                              <img src={cldAvatar(prof.avatar_url, 80)} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#1877F2] font-bold text-xs">
                                {name.charAt(0)}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-[#1C1E21] truncate">{name}</h4>
                            <p className="text-xs text-[#65676B] truncate">@{username}</p>
                          </div>
                        </div>
                        <span className="text-[11px] text-[#65676B] shrink-0">{timeAgo}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
