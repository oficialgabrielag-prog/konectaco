import React from 'react';
import { useStories } from '../context/StoriesContext';
import { cldAvatar } from '../lib/cloudinary';

interface StoryRingAvatarProps {
  userId?: string | null;
  avatarUrl?: string | null;
  name?: string;
  sizeClass?: string;
  innerBorderClass?: string;
  ringPaddingClass?: string;
  imageSize?: number;
  className?: string;
  fallbackTextClass?: string;
  onClick?: (e: React.MouseEvent) => void;
  openStoryOnClick?: boolean;
  showOnlineDot?: boolean;
  forceRing?: boolean;
}

export const StoryRingAvatar: React.FC<StoryRingAvatarProps> = ({
  userId,
  avatarUrl,
  name = 'Membro',
  sizeClass = 'w-10 h-10',
  innerBorderClass = 'border-2 border-white',
  ringPaddingClass = 'p-[2px]',
  imageSize = 64,
  className = '',
  fallbackTextClass = 'font-bold text-xs text-[#1877F2] bg-[#E7F3FF]',
  onClick,
  openStoryOnClick = true,
  showOnlineDot = false,
  forceRing = false
}) => {
  const { hasActiveStory, openUserStories } = useStories();
  const showRing = forceRing || hasActiveStory(userId);
  const initial = (name || 'M').trim().charAt(0).toUpperCase() || 'K';

  const handleClick = (e: React.MouseEvent) => {
    if (showRing && openStoryOnClick && userId) {
      e.stopPropagation();
      openUserStories(userId);
      return;
    }
    onClick?.(e);
  };

  return (
    <div
      onClick={showRing && openStoryOnClick && userId ? handleClick : onClick}
      role={showRing && openStoryOnClick && userId ? 'button' : undefined}
      title={showRing ? `Ver story de ${name} (ativo até 24h)` : undefined}
      className={`relative shrink-0 rounded-full ${sizeClass} ${
        showRing
          ? `${ringPaddingClass} bg-[conic-gradient(#f9a825,#ff315f,#a400ed,#1877ed,#f9a825)] shadow-xs cursor-pointer`
          : 'border border-[#E4E6EB] bg-[#F0F2F5]'
      } ${className}`}
    >
      <div
        className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#F0F2F5] ${
          showRing ? innerBorderClass : ''
        }`}
      >
        {avatarUrl ? (
          <img
            src={cldAvatar(avatarUrl, imageSize)}
            alt={name}
            className="w-full h-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className={`w-full h-full flex items-center justify-center uppercase ${fallbackTextClass}`}>
            {initial}
          </div>
        )}
      </div>

      {showOnlineDot && (
        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white" />
      )}
    </div>
  );
};
