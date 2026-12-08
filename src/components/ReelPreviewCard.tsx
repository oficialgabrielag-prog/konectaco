import React from 'react';
import { Play } from 'lucide-react';
import { cldVideoPoster } from '../lib/cloudinary';

interface ReelPreviewCardProps {
  reel: any;
  onSelect?: (reelId: string) => void;
  className?: string;
}

export const ReelPreviewCard: React.FC<ReelPreviewCardProps> = ({
  reel,
  onSelect,
  className = '',
}) => {
  if (!reel) return null;

  const track = reel?.music_info?.track || reel?.music_track || null;
  const poster =
    reel.thumbnail_url ||
    (reel.video_url ? cldVideoPoster(reel.video_url, 540) : null);
  const authorName =
    reel.profiles?.display_name ||
    reel.profiles?.full_name ||
    reel.profiles?.username ||
    'Criador Konecta';

  return (
    <div
      onClick={() => onSelect?.(reel.id)}
      className={`group relative rounded-2xl overflow-hidden bg-slate-900 border border-[#E4E6EB] cursor-pointer aspect-[9/14] shadow-xs hover:shadow-md transition-all ${className}`}
    >
      {poster ? (
        <img
          src={poster}
          alt={reel.caption || 'Reel KONECTA'}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      ) : reel.video_url ? (
        <video
          src={reel.video_url}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

      <div className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
        <Play size={14} fill="currentColor" className="ml-0.5" />
      </div>

      {reel.status === 'review' && (
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
          Em revisão
        </span>
      )}

      <div className="absolute bottom-0 left-0 right-0 p-3 space-y-1.5 text-white">
        {track?.title && (
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1877F2]/90 text-white text-[10px] font-semibold max-w-full">
            <span className="shrink-0">♫</span>
            <span className="truncate">
              {track.title}
              {track.artist && track.artist !== track.title ? ` · ${track.artist}` : ''}
            </span>
          </div>
        )}
        {reel.caption && (
          <p className="text-xs font-semibold line-clamp-2 leading-snug text-white">
            {reel.caption}
          </p>
        )}
        <p className="text-[11px] text-white/80 truncate">{authorName}</p>
      </div>
    </div>
  );
};
