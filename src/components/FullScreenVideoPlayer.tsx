import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Music2,
  Volume2,
  VolumeX,
  Play,
  MoreHorizontal,
  Smartphone,
  Monitor,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { resolvePublicMediaUrl } from "../lib/mediaStorage";
import { UserBadge } from "./UserBadges";
import { KonectaActions } from "./KonectaActions";
import { LinkifiedText } from "./LinkifiedText";
import type { Profile } from "../types";

export interface FullScreenVideoAuthor {
  id?: string;
  user_id?: string;
  full_name?: string;
  display_name?: string;
  username?: string;
  avatar_url?: string;
  is_verified?: boolean;
  badge_type?: Profile["badge_type"];
}

export interface FullScreenVideoItem {
  id: string;
  post_id?: string | null;
  user_id?: string;
  author_id?: string;
  video_url?: string;
  url?: string;
  thumbnail_url?: string | null;
  caption?: string;
  posts?: { body?: string } | null;
  music_track_id?: string | null;
  music_title?: string | null;
  music_tracks?: {
    id: string;
    title: string;
    artist?: string | null;
    audio_url?: string;
  } | null;
  music_volume?: number;
  original_audio_volume?: number;
  likes_count?: number;
  comments_count?: number;
  shares_count?: number;
  is_liked?: boolean;
  is_saved?: boolean;
  is_following?: boolean;
  author?: FullScreenVideoAuthor;
  profiles?: FullScreenVideoAuthor;
}

export type FullScreenOrientation = "vertical" | "horizontal";

interface FullScreenVideoPlayerProps {
  video: FullScreenVideoItem | null;
  currentUser?: any;
  isFollowing?: boolean;
  orientation?: FullScreenOrientation;
  onChangeOrientation?: (mode: FullScreenOrientation) => void;
  onClose: () => void;
  onLike?: (video: FullScreenVideoItem) => void;
  onComment?: (video: FullScreenVideoItem) => void;
  onShare?: (video: FullScreenVideoItem) => void;
  onSave?: (video: FullScreenVideoItem) => void;
  onFollow?: (authorId: string) => void;
  onSelectAuthor?: (authorId: string) => void;
  onNext?: () => void;
  onPrevious?: () => void;
}

export default function FullScreenVideoPlayer({
  video,
  currentUser,
  isFollowing = false,
  orientation = "vertical",
  onChangeOrientation,
  onClose,
  onLike,
  onComment,
  onShare,
  onSave,
  onFollow,
  onSelectAuthor,
  onNext,
  onPrevious,
}: FullScreenVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const touchStartYRef = useRef<number | null>(null);

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);

  const resolvedVideoUrl =
    resolvePublicMediaUrl(video?.video_url || video?.url) ||
    video?.video_url ||
    video?.url ||
    "";
  const resolvedPosterUrl = resolvePublicMediaUrl(video?.thumbnail_url) || undefined;
  const resolvedAudioUrl = video?.music_tracks?.audio_url
    ? resolvePublicMediaUrl(video.music_tracks.audio_url) || video.music_tracks.audio_url
    : null;

  useEffect(() => {
    const player = videoRef.current;
    const audio = audioRef.current;
    if (!player || !video) return;

    player.pause();
    player.currentTime = 0;
    player.muted = muted;
    player.volume =
      typeof video.original_audio_volume === "number" ? video.original_audio_volume : 0.7;

    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = muted;
      audio.volume = typeof video.music_volume === "number" ? video.music_volume : 0.7;
    }

    setPaused(false);

    const playVideo = async () => {
      try {
        await player.play();
        if (audio) {
          audio.play().catch(() => {});
        }
      } catch {
        setPaused(true);
      }
    };

    void playVideo();

    return () => {
      player.pause();
      player.removeAttribute("src");
      player.load();
      if (audio) {
        audio.pause();
      }
    };
  }, [video?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" && onNext) {
        e.preventDefault();
        onNext();
      }
      if (e.key === "ArrowUp" && onPrevious) {
        e.preventDefault();
        onPrevious();
      }
    };
    const onFsChange = () => setNativeFs(Boolean(document.fullscreenElement));
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      try {
        (screen.orientation as any)?.unlock?.();
      } catch {}
    };
  }, [onClose, onNext, onPrevious]);

  if (!video) return null;

  const author = video.author || video.profiles || {};
  const authorId = author.user_id || author.id || video.author_id || video.user_id || "";
  const authorName =
    author.full_name || author.display_name || author.username || "Utilizador";
  const authorInitial = authorName.charAt(0).toUpperCase();
  const isOwnVideo = Boolean(currentUser?.id && authorId === currentUser.id);
  const captionText = video.caption || video.posts?.body || "Vídeo publicado na KONECTA";
  const musicTitle = video.music_title || video.music_tracks?.title || "Música";

  const togglePlayPause = () => {
    const player = videoRef.current;
    const audio = audioRef.current;
    if (!player) return;

    if (player.paused) {
      player
        .play()
        .then(() => {
          setPaused(false);
          if (audio) {
            audio.volume =
              typeof video.music_volume === "number" ? video.music_volume : 0.7;
            audio.muted = muted;
            audio.play().catch(() => {});
          }
        })
        .catch(() => {});
    } else {
      player.pause();
      audio?.pause();
      setPaused(true);
    }
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (videoRef.current) videoRef.current.muted = nextMuted;
    if (audioRef.current) audioRef.current.muted = nextMuted;
  };

  const applyOrientation = async (mode: FullScreenOrientation) => {
    onChangeOrientation?.(mode);
    setShowMoreMenu(false);
    try {
      const orient = screen.orientation as any;
      if (orient && typeof orient.lock === "function") {
        await orient.lock(mode === "vertical" ? "portrait" : "landscape");
      }
    } catch {
      // Orientation lock optional on desktop browsers
    }
  };

  const toggleNativeFullscreen = async () => {
    setShowMoreMenu(false);
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        await applyOrientation(orientation);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Reprodutor de ${authorName}`}
      className="fixed inset-0 z-[200] bg-black text-white flex flex-col overflow-hidden select-none"
      onTouchStart={(e) => {
        touchStartYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartYRef.current == null) return;
        const deltaY = (e.changedTouches[0]?.clientY ?? 0) - touchStartYRef.current;
        touchStartYRef.current = null;
        if (deltaY < -70 && onNext) onNext();
        else if (deltaY > 70 && onPrevious) onPrevious();
      }}
    >
      {/* VÍDEO */}
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        <div
          className={
            orientation === "horizontal"
              ? "w-full h-full flex items-center justify-center px-0 sm:px-6"
              : "w-full h-full flex items-center justify-center"
          }
        >
          <video
            ref={videoRef}
            key={video.id}
            src={resolvedVideoUrl}
            poster={resolvedPosterUrl}
            autoPlay
            playsInline
            controls={false}
            loop
            muted={muted}
            className={
              orientation === "horizontal"
                ? "w-full max-w-[1200px] aspect-video max-h-full object-contain cursor-pointer"
                : "w-full h-full max-w-[520px] object-contain cursor-pointer"
            }
            onClick={togglePlayPause}
            onPlay={() => {
              setPaused(false);
              if (audioRef.current && audioRef.current.paused) {
                audioRef.current.volume =
                  typeof video.music_volume === "number" ? video.music_volume : 0.7;
                audioRef.current.muted = muted;
                audioRef.current.play().catch(() => {});
              }
            }}
            onPause={() => {
              audioRef.current?.pause();
              setPaused(true);
            }}
          />
        </div>

        {resolvedAudioUrl && (
          <audio ref={audioRef} src={resolvedAudioUrl} preload="metadata" loop />
        )}

        {paused && (
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label="Reproduzir vídeo"
            className="absolute z-10 w-16 h-16 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white cursor-pointer"
          >
            <Play size={30} fill="white" className="ml-0.5" />
          </button>
        )}
      </div>

      {/* GRADIENTES DE LEITURA */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/45 via-transparent to-black/80" />

      {/* TOPO */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-5 gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar reprodutor"
          className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X size={25} />
        </button>

        <div className="flex items-center gap-2 relative">
          {/* ALTERNAR VERTICAL / HORIZONTAL */}
          <div
            role="group"
            aria-label="Orientação do vídeo"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-black/45 border border-white/15 backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => void applyOrientation("vertical")}
              aria-label="Modo vertical"
              className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                orientation === "vertical"
                  ? "bg-[#1877ED] text-white"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <Smartphone size={13} />
              <span className="hidden sm:inline">Vertical</span>
            </button>
            <button
              type="button"
              onClick={() => void applyOrientation("horizontal")}
              aria-label="Modo horizontal"
              className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                orientation === "horizontal"
                  ? "bg-[#1877ED] text-white"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <Monitor size={13} />
              <span className="hidden sm:inline">Horizontal</span>
            </button>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Ativar som" : "Silenciar"}
            className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>

          <button
            type="button"
            onClick={() => setShowMoreMenu((prev) => !prev)}
            aria-label="Mais opções"
            className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center cursor-pointer transition-colors"
          >
            <MoreHorizontal size={23} />
          </button>

          {showMoreMenu && (
            <div className="absolute right-0 top-12 w-52 rounded-2xl bg-[#111827] border border-white/15 shadow-2xl p-1.5 z-30">
              <button
                type="button"
                onClick={() => void toggleNativeFullscreen()}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                {nativeFs ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                <span>{nativeFs ? "Sair de ecrã inteiro" : "Expandir ecrã inteiro"}</span>
              </button>
              <button
                type="button"
                onClick={() => void applyOrientation("vertical")}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Smartphone size={15} />
                <span>Reproduzir na Vertical</span>
              </button>
              <button
                type="button"
                onClick={() => void applyOrientation("horizontal")}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Monitor size={15} />
                <span>Reproduzir na Horizontal</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* NAVEGAÇÃO ENTRE VÍDEOS (DESKTOP / OPCIONAL) */}
      {(onPrevious || onNext) && (
        <div className="hidden sm:flex absolute z-10 right-3 top-1/2 -translate-y-1/2 flex-col gap-2">
          {onPrevious && (
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Vídeo anterior"
              className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/65 flex items-center justify-center cursor-pointer"
            >
              <ChevronUp size={22} />
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Próximo vídeo"
              className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/65 flex items-center justify-center cursor-pointer"
            >
              <ChevronDown size={22} />
            </button>
          )}
        </div>
      )}

      {/* AÇÕES LATERAIS COM KONECTA ACTIONS */}
      <div className="absolute z-10 right-3 bottom-36 sm:bottom-40">
        <KonectaActions
          liked={Boolean(video.is_liked)}
          saved={Boolean(video.is_saved)}
          likes={video.likes_count ?? 0}
          comments={video.comments_count ?? 0}
          shares={video.shares_count ?? 0}
          variant="dark"
          vertical={true}
          onLike={() => onLike?.(video)}
          onComment={() => {
            videoRef.current?.pause();
            audioRef.current?.pause();
            setPaused(true);
            onComment?.(video);
          }}
          onShare={() => onShare?.(video)}
          onSave={() => onSave?.(video)}
          onFullscreen={toggleNativeFullscreen}
        />
      </div>

      {/* INFORMAÇÕES DO AUTOR */}
      <div className="absolute z-10 left-4 right-20 bottom-8">
        <div className="flex items-center gap-3 mb-4">
          <button
            type="button"
            onClick={() => authorId && onSelectAuthor?.(authorId)}
            className="shrink-0 cursor-pointer"
          >
            {author.avatar_url ? (
              <img
                src={author.avatar_url}
                alt={authorName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full border-2 border-white object-cover"
              />
            ) : (
              <div className="w-11 h-11 rounded-full border-2 border-white bg-[#1877ED] text-white text-sm font-bold flex items-center justify-center">
                {authorInitial}
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => authorId && onSelectAuthor?.(authorId)}
            className="min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-bold text-sm truncate text-white">{authorName}</p>
              <UserBadge profile={author} size="xs" />
            </div>
            {author.username && (
              <p className="text-xs text-white/70 truncate">@{author.username}</p>
            )}
          </button>

          {!isOwnVideo && authorId && (
            <button
              type="button"
              onClick={() => onFollow?.(authorId)}
              className={`border rounded-lg px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                isFollowing
                  ? "border-white/50 bg-white/15 text-white"
                  : "border-white text-white hover:bg-white/15"
              }`}
            >
              {isFollowing ? "A seguir" : "Seguir"}
            </button>
          )}
        </div>

        <p className="text-sm leading-5 line-clamp-3">
          <LinkifiedText text={captionText} linkClassName="text-[#7AB8FF] hover:underline font-medium break-all" />
        </p>

        {video.music_track_id && (
          <div className="flex items-center gap-2 mt-3 min-w-0">
            <Music2 size={17} className="shrink-0" />
            <span className="text-xs truncate">{musicTitle}</span>
          </div>
        )}
      </div>
    </div>
  );
}
