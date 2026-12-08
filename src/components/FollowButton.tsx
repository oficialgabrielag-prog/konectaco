import React from 'react';
import { UserPlus, UserCheck, Plus, Check } from 'lucide-react';

interface FollowButtonProps {
  isFollowing: boolean;
  onToggle: (e?: React.MouseEvent) => void;
  loading?: boolean;
  variant?: 'pill' | 'inline' | 'reel-badge' | 'reel-pill';
  followLabel?: string;
  followingLabel?: string;
  className?: string;
}

export const FollowButton: React.FC<FollowButtonProps> = ({
  isFollowing,
  onToggle,
  loading = false,
  variant = 'pill',
  followLabel = 'Seguir',
  followingLabel = 'A seguir',
  className = ''
}) => {
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (loading) return;
    try {
      navigator.vibrate?.(10);
    } catch {}
    onToggle(e);
  };

  if (variant === 'reel-badge') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        aria-label={isFollowing ? 'A seguir criador' : 'Seguir criador'}
        className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center shadow-md border-2 border-white transition-all active:scale-90 cursor-pointer ${
          isFollowing
            ? 'bg-white text-[#1877F2]'
            : 'bg-[#1877F2] text-white hover:bg-[#0866D1]'
        } ${className}`}
      >
        {isFollowing ? <Check size={12} strokeWidth={3.2} /> : <Plus size={13} strokeWidth={3.2} />}
      </button>
    );
  }

  if (variant === 'reel-pill') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${
          isFollowing
            ? 'bg-[#F0F2F5] text-[#1C1E21]'
            : 'bg-[#1877F2] text-white hover:bg-[#0866D1]'
        } ${className}`}
      >
        {isFollowing ? followingLabel : followLabel}
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        aria-pressed={isFollowing}
        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors active:scale-95 shrink-0 ${
          isFollowing
            ? 'bg-[#F0F2F5] text-[#65676B] hover:bg-[#E4E6EB]'
            : 'bg-[#E7F3FF] text-[#1877F2] hover:bg-[#1877F2] hover:text-white'
        } ${className}`}
      >
        {isFollowing ? (
          <>
            <UserCheck size={14} strokeWidth={2.2} />
            <span>{followingLabel}</span>
          </>
        ) : (
          <>
            <UserPlus size={14} strokeWidth={2.2} />
            <span>{followLabel}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      aria-pressed={isFollowing}
      className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2 rounded-lg text-xs font-semibold transition-colors active:scale-95 ${
        isFollowing
          ? 'bg-[#E4E6EB] text-[#1C1E21] hover:bg-[#D8DADF]'
          : 'bg-[#1877F2] text-white hover:bg-[#0866D1]'
      } ${className}`}
    >
      {isFollowing ? (
        <>
          <UserCheck size={15} strokeWidth={2.2} />
          <span>{loading ? '...' : followingLabel}</span>
        </>
      ) : (
        <>
          <UserPlus size={15} strokeWidth={2.2} />
          <span>{loading ? '...' : followLabel}</span>
        </>
      )}
    </button>
  );
};
