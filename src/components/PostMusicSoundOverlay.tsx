import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface PostMusicSoundOverlayProps {
  postId: string;
}

export const PostMusicSoundOverlay: React.FC<PostMusicSoundOverlayProps> = ({ postId }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const handleState = (e: Event) => {
      const detail = (e as CustomEvent<{ postId?: string; isPlaying?: boolean; isMuted?: boolean }>).detail;
      if (detail?.postId === postId) {
        setIsPlaying(Boolean(detail.isPlaying));
        setIsMuted(Boolean(detail.isMuted));
      }
    };
    window.addEventListener('konecta-post-audio-state', handleState);
    return () => window.removeEventListener('konecta-post-audio-state', handleState);
  }, [postId]);

  const activeSound = isPlaying && !isMuted;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent('konecta-toggle-post-audio', { detail: { postId } }));
      }}
      aria-label={activeSound ? 'Silenciar música' : 'Ouvir música do post'}
      title={activeSound ? 'Silenciar música' : 'Tocar música'}
      className={`absolute bottom-3 right-3 z-20 w-9 h-9 rounded-full flex items-center justify-center text-white shadow-md backdrop-blur-xs transition-all active:scale-90 ${
        activeSound ? 'bg-[#1877F2]' : 'bg-black/65 hover:bg-black/80'
      }`}
    >
      {activeSound ? <Volume2 size={17} /> : <VolumeX size={17} />}
    </button>
  );
};
