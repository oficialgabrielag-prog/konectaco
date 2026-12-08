import React, { useState } from 'react';
import { CommentItem } from '../types';
import { UserBadge } from './UserBadges';
import { cldAvatar } from '../lib/cloudinary';
import { Heart } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { LinkifiedText } from './LinkifiedText';

interface CommentCardProps {
  comment: CommentItem;
  onReply?: (commentId: string, authorName: string) => void;
}

export const CommentCard: React.FC<CommentCardProps> = ({ comment, onReply }) => {
  const [isAdorado, setIsAdorado] = useState(false);
  const authorName = comment.profiles?.full_name || 'Utilizador Konecta';
  const authorAvatar = comment.profiles?.avatar_url;
  const timeAgo = comment.created_at
    ? formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: ptBR })
    : '';

  return (
    <div className="flex items-start gap-2.5">
      <div className="w-9 h-9 rounded-full bg-[#E4E6EB] overflow-hidden shrink-0">
        {authorAvatar ? (
          <img 
            src={cldAvatar(authorAvatar, 36)} 
            alt={authorName} 
            className="w-full h-full object-cover" 
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-bold text-[#1877F2] text-xs bg-[#E4E6EB]">
            {authorName.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        {/* Facebook-style Bubble */}
        <div className="bg-[#F0F2F5] rounded-[18px] px-3.5 py-2 inline-block max-w-full">
          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
            <span className="font-bold text-[13px] text-[#1C1E21] leading-tight">
              {authorName}
            </span>
            <UserBadge profile={comment.profiles} size="xs" showPlan={false} />
          </div>
          <p className="text-[14px] text-[#1C1E21] leading-relaxed whitespace-pre-wrap font-normal break-words">
            <LinkifiedText text={comment.content} />
          </p>
        </div>

        {/* Comment Action Links */}
        <div className="flex items-center gap-3 text-xs text-[#65676B] font-semibold mt-1 ml-3">
          <span>{timeAgo}</span>
          
          <button
            type="button"
            onClick={() => setIsAdorado(prev => !prev)}
            aria-label="Adoro"
            title="Adoro"
            className={`inline-flex items-center gap-1 transition-colors hover:text-[#E41E3F] ${
              isAdorado ? 'text-[#E41E3F]' : 'text-[#65676B]'
            }`}
          >
            <Heart
              size={13}
              fill={isAdorado ? '#E41E3F' : 'none'}
              strokeWidth={2}
              className={isAdorado ? 'text-[#E41E3F]' : ''}
            />
            {isAdorado && <span className="tabular-nums font-bold">1</span>}
          </button>

          {onReply && (
            <button
              type="button"
              onClick={() => onReply(comment.id, authorName)}
              className="hover:underline text-[#65676B]"
            >
              Responder
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
