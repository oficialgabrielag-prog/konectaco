import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSwipeBackGesture } from '../hooks/useSwipeBackGesture';

interface SwipeBackContainerProps {
  onBack?: () => void;
  enabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const SwipeBackContainer: React.FC<SwipeBackContainerProps> = ({
  onBack,
  enabled = true,
  className = '',
  children
}) => {
  const {
    gestureHandlers,
    gestureStyle,
    direction,
    progress,
    isDragging
  } = useSwipeBackGesture({
    enabled: Boolean(enabled && onBack),
    onBack
  });

  const showHint = isDragging && progress > 0.22 && direction !== null;

  return (
    <div
      {...gestureHandlers}
      style={gestureStyle}
      className={`relative ${className}`}
    >
      {showHint && (
        <div
          aria-hidden="true"
          className={`fixed top-1/2 -translate-y-1/2 z-[120] pointer-events-none flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1C1E21]/85 text-white text-xs font-bold shadow-lg backdrop-blur-md transition-opacity ${
            direction === 'right' ? 'left-3' : 'right-3'
          }`}
          style={{ opacity: Math.min(1, progress * 1.25) }}
        >
          {direction === 'right' ? <ChevronLeft size={16} /> : null}
          <span>Voltar</span>
          {direction === 'left' ? <ChevronRight size={16} /> : null}
        </div>
      )}
      {children}
    </div>
  );
};
