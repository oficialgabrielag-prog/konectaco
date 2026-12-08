import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RealHeartEmblemIcon } from './RealisticIcons';

interface LikeButtonProps {
  isLiked: boolean;
  likesCount: number;
  onToggle: (e?: React.MouseEvent) => void;
  disabled?: boolean;
  variant?: 'reel' | 'feed' | 'compact';
  showLabel?: boolean;
}

export const LikeButton: React.FC<LikeButtonProps> = ({
  isLiked,
  likesCount,
  onToggle,
  disabled = false,
  variant = 'reel',
  showLabel = true
}) => {
  const [burstKey, setBurstKey] = useState(0);
  const [showBurst, setShowBurst] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    if (!isLiked) {
      setBurstKey(prev => prev + 1);
      setShowBurst(true);
      setTimeout(() => setShowBurst(false), 650);
      try {
        navigator.vibrate?.(12);
      } catch {}
    }
    onToggle(e);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('pt-AO', { notation: 'compact' }).format(Math.max(0, num));
  };

  if (variant === 'feed' || variant === 'compact') {
    const iconSize = variant === 'compact' ? 22 : 25;
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        aria-pressed={isLiked}
        aria-label={isLiked ? 'Desadorar' : 'Adoro'}
        className={`group relative inline-flex items-center gap-2 min-h-[44px] px-2.5 -ml-2 rounded-xl transition-colors active:scale-95 select-none ${
          isLiked
            ? 'text-[#FF3040]'
            : 'text-gray-600 hover:text-[#FF3040] hover:bg-red-50/60'
        }`}
      >
        <div className="relative flex items-center justify-center">
          <motion.div
            key={isLiked ? `liked-${burstKey}` : 'unliked'}
            initial={false}
            animate={isLiked ? { scale: [1, 1.32, 0.92, 1] } : { scale: 1 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <RealHeartEmblemIcon
              size={iconSize}
              active={isLiked}
              className="group-hover:scale-105 transition-transform"
            />
          </motion.div>

          <AnimatePresence>
            {showBurst && (
              <motion.span
                key={`ring-${burstKey}`}
                initial={{ scale: 0.4, opacity: 0.7 }}
                animate={{ scale: 2.1, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full border-2 border-[#FF3040] pointer-events-none"
              />
            )}
          </AnimatePresence>
        </div>

        {showLabel && (
          <span
            className={`text-[13px] font-bold tabular-nums tracking-tight ${
              isLiked ? 'text-[#FF3040]' : 'text-gray-600 group-hover:text-[#FF3040]'
            }`}
          >
            {formatNumber(likesCount)}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-pressed={isLiked}
      aria-label={isLiked ? 'Desadorar publicação' : 'Adoro'}
      className="flex flex-col items-center justify-center min-w-[44px] min-h-[44px] group relative select-none active:scale-90 transition-transform"
    >
      <motion.div
        key={isLiked ? `reel-liked-${burstKey}` : 'reel-unliked'}
        whileTap={{ scale: 0.8 }}
        animate={isLiked ? { scale: [1, 1.32, 0.94, 1] } : { scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]"
      >
        <RealHeartEmblemIcon
          size={36}
          active={isLiked}
          className={`transition-transform group-hover:scale-105 ${isLiked ? '' : 'text-white'}`}
        />
      </motion.div>
      <span className="text-white text-xs font-bold tabular-nums mt-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
        {formatNumber(likesCount)}
      </span>

      <AnimatePresence>
        {showBurst &&
          [0, 1, 2, 3, 4, 5].map((i) => {
            const angle = (i * 60 - 90) * (Math.PI / 180);
            const dist = 26 + (i % 2) * 8;
            return (
              <motion.div
                key={`${burstKey}-${i}`}
                initial={{ opacity: 1, scale: 0.3, x: 0, y: 0 }}
                animate={{
                  opacity: 0,
                  scale: 1,
                  x: Math.cos(angle) * dist,
                  y: Math.sin(angle) * dist - 8
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="absolute top-3 pointer-events-none"
              >
                <RealHeartEmblemIcon size={13} active />
              </motion.div>
            );
          })}
      </AnimatePresence>
    </button>
  );
};
