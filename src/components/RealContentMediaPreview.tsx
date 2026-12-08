import React, { useState, useEffect, useRef } from 'react';
import { Film, Image as ImageIcon, Maximize2, ExternalLink, RefreshCw, Loader2 } from 'lucide-react';
import { cldImage, cldVideo, cldVideoOriginalFallback, cldVideoPoster } from '../lib/cloudinary';
import { isR2MediaUrl, resolvePublicMediaUrl, resolveR2ProxyFallbackUrl } from '../lib/mediaStorage';

export interface RealMediaPreviewProps {
  contentType?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  thumbnailUrl?: string | null;
  title?: string | null;
  variant?: 'footer' | 'footer-ticker' | 'admin-card' | 'admin-compact' | 'modal-preview';
  onOpenImage?: (url: string) => void;
  onOpenRoute?: () => void;
  className?: string;
}

function isProbablyVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return (
    url.includes('/video/upload/') ||
    /\/konecta\/(?:reels\/videos|reels|studio_clips)\//i.test(url) ||
    /\.(mp4|webm|mov|m4v|mkv|3gp)(\?|$)/i.test(url)
  );
}

export const RealContentMediaPreview: React.FC<RealMediaPreviewProps> = ({
  contentType,
  imageUrl,
  videoUrl,
  thumbnailUrl,
  title,
  variant = 'admin-card',
  onOpenImage,
  onOpenRoute,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const normalizedImageUrl = resolvePublicMediaUrl(imageUrl);
  const normalizedVideoUrl = resolvePublicMediaUrl(videoUrl);
  const normalizedThumbUrl = resolvePublicMediaUrl(thumbnailUrl);

  const effectiveVideoUrl =
    normalizedVideoUrl || (isProbablyVideoUrl(normalizedImageUrl) ? normalizedImageUrl : null);
  const isVideo = Boolean(effectiveVideoUrl);
  const videoIsR2 = isR2MediaUrl(effectiveVideoUrl);

  const cleanThumbUrl =
    normalizedThumbUrl && !isProbablyVideoUrl(normalizedThumbUrl) ? normalizedThumbUrl : null;
  const rawPoster =
    cleanThumbUrl ||
    (!isProbablyVideoUrl(normalizedImageUrl) ? normalizedImageUrl : null) ||
    (effectiveVideoUrl && !videoIsR2 ? cldVideoPoster(effectiveVideoUrl) : null) ||
    null;

  const optimizedImage = rawPoster
    ? isR2MediaUrl(rawPoster)
      ? rawPoster
      : cldImage(rawPoster, {
          w: variant === 'footer-ticker' ? 160 : variant === 'admin-compact' ? 280 : variant === 'footer' ? 640 : 800,
        }) || rawPoster
    : null;

  const optimizedVideo = effectiveVideoUrl
    ? videoIsR2
      ? effectiveVideoUrl
      : cldVideo(effectiveVideoUrl, variant === 'footer' ? 540 : 720) || effectiveVideoUrl
    : null;
  const originalFallback = effectiveVideoUrl
    ? videoIsR2
      ? resolveR2ProxyFallbackUrl(effectiveVideoUrl) || effectiveVideoUrl
      : cldVideoOriginalFallback(effectiveVideoUrl) || effectiveVideoUrl
    : null;

  const [imgSrc, setImgSrc] = useState<string | null>(optimizedImage);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string | null>(optimizedVideo);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoBuffering, setVideoBuffering] = useState(false);

  useEffect(() => {
    setImgSrc(optimizedImage);
    setImgFailed(false);
    setVideoSrc(optimizedVideo);
    setVideoFailed(false);
    setVideoBuffering(false);
  }, [optimizedImage, optimizedVideo]);

  useEffect(() => {
    return () => {
      const v = videoRef.current;
      if (v) {
        try {
          v.pause();
          v.removeAttribute('src');
          v.load();
        } catch {}
      }
    };
  }, []);

  if (!isVideo && !imgSrc) {
    return null;
  }

  const sizeClass =
    variant === 'footer-ticker'
      ? 'w-14 h-12 sm:w-16 sm:h-12 aspect-[4/3] rounded-md shrink-0'
      : variant === 'footer'
        ? 'w-full aspect-video max-h-48 rounded-lg'
        : variant === 'admin-compact'
          ? 'w-24 h-24 sm:w-28 sm:h-28 rounded-xl shrink-0'
          : variant === 'modal-preview'
            ? 'w-full h-44 rounded-2xl'
            : 'w-full max-w-md h-56 sm:h-64 rounded-xl';

  const handleVideoErrorOrEmptyTrack = () => {
    setVideoBuffering(false);
    if (originalFallback && videoSrc !== originalFallback) {
      setVideoSrc(originalFallback);
    } else if (effectiveVideoUrl && videoSrc !== effectiveVideoUrl) {
      setVideoSrc(effectiveVideoUrl);
    } else {
      setVideoFailed(true);
    }
  };

  if (variant === 'footer-ticker' && isVideo && imgSrc && !imgFailed) {
    return (
      <div
        onClick={(e) => {
          if (onOpenRoute) {
            e.stopPropagation();
            onOpenRoute();
          }
        }}
        className={`relative overflow-hidden bg-slate-900 border border-white/10 group ${sizeClass} ${
          onOpenRoute ? 'cursor-pointer' : ''
        } ${className}`}
      >
        <img
          src={imgSrc}
          alt={title || 'Conteúdo em destaque'}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => {
            if (rawPoster && imgSrc !== rawPoster) {
              setImgSrc(rawPoster);
            } else {
              setImgFailed(true);
            }
          }}
          className="w-full h-full object-cover"
        />
        <span className="pointer-events-none absolute bottom-1 right-1 w-4 h-4 rounded bg-black/70 text-white flex items-center justify-center">
          <Film size={10} />
        </span>
      </div>
    );
  }

  if (isVideo && videoSrc && !videoFailed) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative overflow-hidden bg-slate-950 border border-black/10 group ${sizeClass} ${className}`}
      >
        <video
          ref={videoRef}
          src={videoSrc}
          poster={imgSrc || undefined}
          controls={variant !== 'footer-ticker'}
          playsInline
          muted
          preload="metadata"
          disablePictureInPicture
          {...({ 'webkit-playsinline': 'true' } as any)}
          onWaiting={() => setVideoBuffering(true)}
          onCanPlay={() => setVideoBuffering(false)}
          onPlaying={() => setVideoBuffering(false)}
          onLoadedData={(e) => {
            const v = e.currentTarget;
            if (v.readyState >= 2 && (v.videoWidth === 0 || v.videoHeight === 0)) {
              handleVideoErrorOrEmptyTrack();
            } else {
              setVideoBuffering(false);
            }
          }}
          onError={handleVideoErrorOrEmptyTrack}
          className="w-full h-full object-cover bg-black"
        />
        {videoBuffering && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
            <Loader2 size={18} className="animate-spin text-konecta-gold" />
          </div>
        )}
        <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-white text-[10px] font-black uppercase tracking-wider">
          <Film size={12} />
          <span>Vídeo</span>
        </div>
        {onOpenRoute && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenRoute();
            }}
            title="Abrir conteúdo completo"
            className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/60 hover:bg-black/80 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          >
            <ExternalLink size={12} />
          </button>
        )}
      </div>
    );
  }

  if (isVideo && effectiveVideoUrl && videoFailed && !imgSrc) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col items-center justify-center gap-2 bg-slate-900 text-white border border-white/10 p-3 text-center ${sizeClass} ${className}`}
      >
        <Film size={18} className="text-konecta-gold" />
        <button
          type="button"
          onClick={() => {
            setVideoFailed(false);
            setVideoSrc(optimizedVideo || effectiveVideoUrl);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-konecta-gold text-konecta-navy text-[11px] font-bold"
        >
          <RefreshCw size={11} />
          <span>Tentar novamente</span>
        </button>
      </div>
    );
  }

  if (imgSrc && !imgFailed) {
    const clickable = Boolean(onOpenImage || onOpenRoute);
    return (
      <div
        onClick={(e) => {
          if (onOpenImage && rawPoster) {
            e.stopPropagation();
            onOpenImage(rawPoster);
          } else if (onOpenRoute) {
            e.stopPropagation();
            onOpenRoute();
          }
        }}
        className={`relative overflow-hidden bg-gray-100 border border-black/5 group ${sizeClass} ${
          clickable ? 'cursor-pointer' : ''
        } ${className}`}
      >
        <img
          src={imgSrc}
          alt={title || 'Média do conteúdo'}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => {
            if (rawPoster && imgSrc !== rawPoster) {
              setImgSrc(rawPoster);
            } else {
              setImgFailed(true);
            }
          }}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {isVideo && (
          <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-black uppercase">
            <Film size={11} />
            <span>Vídeo</span>
          </div>
        )}
        {onOpenImage && rawPoster && (
          <span className="pointer-events-none absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Maximize2 size={12} />
          </span>
        )}
      </div>
    );
  }

  if (variant === 'footer-ticker') {
    return null;
  }

  return (
    <div
      className={`flex items-center justify-center bg-gray-100 border border-dashed border-gray-200 text-gray-400 ${sizeClass} ${className}`}
    >
      <div className="flex flex-col items-center gap-1 text-[10px] font-semibold">
        {isVideo ? <Film size={18} /> : <ImageIcon size={18} />}
        <span>Média indisponível</span>
      </div>
    </div>
  );
};
