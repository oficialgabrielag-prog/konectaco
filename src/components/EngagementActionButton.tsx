import React from 'react';
import { formatEngagementCount, normalizeEngagementCount } from '../lib/engagement';
import { RealCommentIcon, RealShareIcon } from './RealisticIcons';

interface EngagementActionButtonProps {
  variant: 'comment' | 'share';
  count?: number | null;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean;
  label?: string;
  title?: string;
  ariaLabel?: string;
  className?: string;
  iconSize?: number;
}

export const EngagementActionButton: React.FC<EngagementActionButtonProps> = ({
  variant,
  count,
  onClick,
  active = false,
  label,
  title,
  ariaLabel,
  className = '',
  iconSize,
}) => {
  const safeCount = normalizeEngagementCount(count);
  const formattedCount = formatEngagementCount(safeCount);
  const hasEngagement = safeCount > 0;

  const isComment = variant === 'comment';
  const defaultAria = isComment
    ? `Comentários (${safeCount})`
    : `Partilhar (${safeCount})`;

  const resolvedIconSize = iconSize ?? (isComment ? 20 : 19);

  const badgeToneClass = isComment
    ? active || hasEngagement
      ? 'bg-[#1877F2] text-white ring-2 ring-white'
      : 'bg-[#F0F2F5] text-[#65676B] border border-[#E4E6EB] ring-2 ring-white'
    : hasEngagement
      ? 'bg-[#123B83] text-white ring-2 ring-white'
      : 'bg-[#F0F2F5] text-[#65676B] border border-[#E4E6EB] ring-2 ring-white';

  const buttonToneClass = active
    ? 'text-[#1877F2] bg-[#E7F3FF]'
    : 'text-[#65676B] hover:text-[#1C1E21] hover:bg-[#F0F2F5]';

  return (
    <button
      type="button"
      onClick={onClick}
      title={title || ariaLabel || defaultAria}
      aria-label={ariaLabel || defaultAria}
      aria-pressed={isComment ? active : undefined}
      className={`group relative inline-flex items-center justify-center gap-2 min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-[13px] font-semibold transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]/40 select-none ${buttonToneClass} ${className}`}
    >
      <span className="relative inline-flex items-center justify-center">
        {isComment ? (
          <RealCommentIcon size={resolvedIconSize} active={active} />
        ) : (
          <RealShareIcon size={resolvedIconSize} />
        )}
        <span
          data-testid={`engagement-badge-${variant}`}
          aria-hidden="true"
          className={`absolute -top-2 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-none tabular-nums inline-flex items-center justify-center transition-colors pointer-events-none ${badgeToneClass}`}
        >
          {formattedCount}
        </span>
      </span>

      {label && (
        <span className="text-[13px] font-semibold tracking-tight whitespace-nowrap">
          {label}
        </span>
      )}
    </button>
  );
};
