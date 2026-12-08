import React, { useState } from 'react';
import { CommentItem } from '../types';
import { cldAvatar } from '../lib/cloudinary';
import { Heart, CornerDownRight, ChevronRight, Send, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { UserBadge } from './UserBadges';
import { CommentRepliesModal } from './CommentRepliesModal';
import { LinkifiedText } from './LinkifiedText';

interface ThreadedCommentsListProps {
  comments: CommentItem[];
  user: any;
  onRequireAuth: () => void;
  onSelectUser?: (userId: string) => void;
  onAddReply: (parentCommentId: string, text: string) => Promise<void> | void;
  loading?: boolean;
  emptyText?: string;
  maxHeightClass?: string;
}

export const ThreadedCommentsList: React.FC<ThreadedCommentsListProps> = ({
  comments,
  user,
  onRequireAuth,
  onSelectUser,
  onAddReply,
  loading = false,
  emptyText = 'Ainda sem comentários. Sê o primeiro a comentar!',
  maxHeightClass = '',
}) => {
  const [commentAdoros, setCommentAdoros] = useState<Record<string, boolean>>({});
  const [replyTo, setReplyTo] = useState<{ rootId: string; authorName: string } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const activeParentComment = activeThreadId
    ? comments.find((c) => c.id === activeThreadId) || null
    : null;

  if (loading && comments.length === 0) {
    return (
      <div className="py-3 text-center text-xs text-[#65676B]">
        A carregar comentários...
      </div>
    );
  }

  if (!comments || comments.length === 0) {
    return (
      <p className="text-xs text-[#65676B] italic py-1">{emptyText}</p>
    );
  }

  const allIds = new Set(comments.map((c) => c.id));
  const rootComments = comments.filter(
    (c) => !c.parent_comment_id || !allIds.has(c.parent_comment_id)
  );

  const toggleCommentAdoro = (commentId: string) => {
    setCommentAdoros((prev) => ({ ...prev, [commentId]: !prev[commentId] }));
  };

  const handleSubmitReply = async (rootId: string) => {
    const trimmed = replyText.trim();
    if (!trimmed || submittingReply) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmittingReply(true);
    try {
      await onAddReply(rootId, trimmed);
      setActiveThreadId(rootId);
      setReplyTo(null);
      setReplyText('');
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <div className={`space-y-3 ${maxHeightClass}`}>
      {rootComments.map((comment) => {
        const authorName =
          comment.profiles?.full_name ||
          comment.profiles?.display_name ||
          'Membro Konecta';
        const avatarUrl = comment.profiles?.avatar_url;
        const userId = comment.user_id || (comment as any).author_id;
        const timeAgo = comment.created_at
          ? formatDistanceToNow(new Date(comment.created_at), {
              addSuffix: true,
              locale: ptBR,
            })
          : '';
        const isAdorado = Boolean(commentAdoros[comment.id]);
        const replies = comments.filter(
          (c) => c.parent_comment_id === comment.id
        );
        const isReplyingThis = replyTo?.rootId === comment.id;

        return (
          <div key={comment.id} className="space-y-2">
            {/* Root comment */}
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => userId && onSelectUser?.(userId)}
                className="w-8 h-8 rounded-full bg-[#E4E6EB] overflow-hidden shrink-0 flex items-center justify-center"
              >
                {avatarUrl ? (
                  <img
                    src={cldAvatar(avatarUrl, 40)}
                    alt={authorName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="font-bold text-xs text-[#1877F2]">
                    {authorName.charAt(0).toUpperCase()}
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="bg-[#F0F2F5] rounded-2xl px-3.5 py-2 inline-block max-w-full">
                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <button
                      type="button"
                      onClick={() => userId && onSelectUser?.(userId)}
                      className="font-bold text-[13px] text-[#1C1E21] hover:underline text-left"
                    >
                      {authorName}
                    </button>
                    <UserBadge profile={comment.profiles} size="xs" showPlan={false} />
                  </div>
                  <p className="text-[13.5px] text-[#1C1E21] leading-snug whitespace-pre-wrap break-words">
                    <LinkifiedText text={comment.content || (comment as any).body} />
                  </p>
                </div>

                <div className="flex items-center gap-3.5 text-xs text-[#65676B] font-semibold mt-1 ml-2.5">
                  <span>{timeAgo}</span>

                  <button
                    type="button"
                    onClick={() => toggleCommentAdoro(comment.id)}
                    aria-label="Adoro"
                    title="Adoro"
                    className={`inline-flex items-center gap-1 transition-colors ${
                      isAdorado
                        ? 'text-[#E41E3F]'
                        : 'text-[#65676B] hover:text-[#E41E3F]'
                    }`}
                  >
                    <Heart
                      size={13}
                      fill={isAdorado ? '#E41E3F' : 'none'}
                      strokeWidth={2}
                    />
                    {isAdorado && (
                      <span className="tabular-nums font-bold">1</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        onRequireAuth();
                        return;
                      }
                      setReplyTo(
                        isReplyingThis
                          ? null
                          : { rootId: comment.id, authorName }
                      );
                      setReplyText('');
                    }}
                    className="hover:underline text-[#65676B]"
                  >
                    Responder
                  </button>
                </div>
              </div>
            </div>

            {/* Single-screen Replies Trigger */}
            {replies.length > 0 && (
              <div className="ml-10">
                <button
                  type="button"
                  onClick={() => setActiveThreadId(comment.id)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#0B1F44] hover:text-[#1877F2] py-1 transition-colors"
                >
                  <CornerDownRight size={14} />
                  <span>
                    {replies.length === 1
                      ? 'Ver 1 resposta'
                      : `Ver ${replies.length} respostas`}
                  </span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}

            {/* Inline Reply Composer */}
            {isReplyingThis && (
              <div className="ml-8 flex items-center gap-2 bg-white border border-[#E4E6EB] rounded-full px-3 py-1.5 shadow-2xs">
                <input
                  type="text"
                  autoFocus
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitReply(comment.id);
                    }
                  }}
                  placeholder={`Responder a @${replyTo?.authorName || authorName}...`}
                  className="flex-1 bg-transparent text-xs text-[#1C1E21] outline-none min-w-0"
                />
                <button
                  type="button"
                  onClick={() => handleSubmitReply(comment.id)}
                  disabled={!replyText.trim() || submittingReply}
                  aria-label="Enviar resposta"
                  title="Enviar resposta"
                  className="w-7 h-7 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
                >
                  <Send size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setReplyText('');
                  }}
                  aria-label="Cancelar resposta"
                  className="w-7 h-7 rounded-full hover:bg-[#F0F2F5] text-[#65676B] flex items-center justify-center shrink-0"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        );
      })}

      <CommentRepliesModal
        isOpen={Boolean(activeParentComment)}
        parentComment={activeParentComment}
        allComments={comments}
        currentUser={user}
        onClose={() => setActiveThreadId(null)}
        onAddReply={onAddReply}
        onRequireAuth={onRequireAuth}
        onSelectUser={onSelectUser}
      />
    </div>
  );
};
