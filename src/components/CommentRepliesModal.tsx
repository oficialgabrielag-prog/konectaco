import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Heart, MessageCircle, Send, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CommentItem } from '../types';
import { useHideBottomNav, useUI } from '../context/UIContext';
import { cldAvatar } from '../lib/cloudinary';
import { UserBadge } from './UserBadges';
import { LinkifiedText } from './LinkifiedText';

interface CommentRepliesModalProps {
  isOpen: boolean;
  parentComment: CommentItem | null;
  allComments: CommentItem[];
  currentUser: any;
  onClose: () => void;
  onAddReply: (parentCommentId: string, text: string) => Promise<void> | void;
  onRequireAuth?: () => void;
  onSelectUser?: (userId: string) => void;
}

export const CommentRepliesModal: React.FC<CommentRepliesModalProps> = ({
  isOpen,
  parentComment,
  allComments,
  currentUser,
  onClose,
  onAddReply,
  onRequireAuth,
  onSelectUser
}) => {
  useHideBottomNav('comment-replies-modal', isOpen && Boolean(parentComment));
  const { keyboardHeight } = useUI();

  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [adoros, setAdoros] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setReplyText('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, parentComment?.id, onClose]);

  if (!isOpen || !parentComment) return null;

  const replies = allComments.filter((c) => c.parent_comment_id === parentComment.id);
  const parentAuthor =
    parentComment.profiles?.full_name ||
    parentComment.profiles?.display_name ||
    'Membro Konecta';
  const parentAvatar = parentComment.profiles?.avatar_url;
  const parentUserId = parentComment.user_id || (parentComment as any).author_id;
  const parentTime = parentComment.created_at
    ? formatDistanceToNow(new Date(parentComment.created_at), { addSuffix: true, locale: ptBR })
    : '';
  const parentAdorado = Boolean(adoros[parentComment.id]);

  const currentUserName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.display_name ||
    'Tu';
  const currentUserAvatar = currentUser?.user_metadata?.avatar_url;

  const handleToggleAdoro = (id: string) => {
    setAdoros((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleFocusWithMention = (name?: string) => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (name && !replyText.startsWith(`@${name} `)) {
      setReplyText(`@${name} `);
    }
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || submitting) return;
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    setSubmitting(true);
    try {
      await onAddReply(parentComment.id, trimmed);
      setReplyText('');
    } finally {
      setSubmitting(false);
    }
  };

  const screen = (
    <div
      className="fixed inset-0 z-[10005] bg-[#F0F2F5] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Respostas ao comentário"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#E4E6EB] h-14 px-3 sm:px-4 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 min-h-[44px] px-2 -ml-1 rounded-xl text-[#0B1F44] font-bold text-[15px] hover:bg-[#F0F2F5] transition-colors"
          aria-label="Voltar"
        >
          <ArrowLeft size={20} />
          <span>Respostas</span>
          <span className="text-xs font-semibold text-[#65676B] tabular-nums">
            ({replies.length})
          </span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="min-w-[44px] min-h-[44px] -mr-1 rounded-full hover:bg-[#F0F2F5] text-[#65676B] flex items-center justify-center transition-colors"
        >
          <X size={20} />
        </button>
      </header>

      {/* Scrollable Feed of Parent Comment + Replies */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto pb-6">
          {/* Pinned Parent Comment */}
          <div className="bg-white border-b border-[#E4E6EB] px-4 py-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => {
                  if (parentUserId) {
                    onSelectUser?.(parentUserId);
                    onClose();
                  }
                }}
                className="w-10 h-10 rounded-full bg-[#E4E6EB] overflow-hidden shrink-0 flex items-center justify-center"
              >
                {parentAvatar ? (
                  <img
                    src={cldAvatar(parentAvatar, 48)}
                    alt={parentAuthor}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-bold text-sm text-[#1877F2]">
                    {parentAuthor.charAt(0).toUpperCase()}
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (parentUserId) {
                        onSelectUser?.(parentUserId);
                        onClose();
                      }
                    }}
                    className="font-bold text-[14px] text-[#0B1F44] hover:underline text-left"
                  >
                    {parentAuthor}
                  </button>
                  <UserBadge profile={parentComment.profiles} size="xs" showPlan={false} />
                  {parentTime && (
                    <span className="text-xs text-[#65676B]">· {parentTime}</span>
                  )}
                </div>

                <p className="mt-1.5 text-[14.5px] text-[#1C1E21] leading-relaxed whitespace-pre-wrap break-words">
                  <LinkifiedText text={parentComment.content || (parentComment as any).body} />
                </p>

                <div className="mt-3 flex items-center gap-4 text-xs font-semibold text-[#65676B]">
                  <button
                    type="button"
                    onClick={() => handleToggleAdoro(parentComment.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[32px] transition-colors ${
                      parentAdorado ? 'text-[#E41E3F]' : 'hover:text-[#E41E3F]'
                    }`}
                  >
                    <Heart
                      size={14}
                      fill={parentAdorado ? '#E41E3F' : 'none'}
                      strokeWidth={2}
                    />
                    <span>Adoro{parentAdorado ? ' · 1' : ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFocusWithMention(parentAuthor)}
                    className="inline-flex items-center gap-1.5 min-h-[32px] hover:text-[#1877F2] transition-colors"
                  >
                    <MessageCircle size={14} />
                    <span>Responder</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Replies Section */}
          <div className="px-4 pt-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#65676B]">
              {replies.length === 0
                ? 'Sem respostas ainda'
                : replies.length === 1
                  ? '1 resposta'
                  : `${replies.length} respostas`}
            </div>

            {replies.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E4E6EB] p-6 text-center">
                <p className="text-sm text-[#65676B]">
                  Ainda não existem respostas a este comentário.
                </p>
                <p className="text-xs text-[#8A8D91] mt-1">
                  Escreve abaixo para continuar a conversa.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {replies.map((reply) => {
                  const replyAuthor =
                    reply.profiles?.full_name ||
                    reply.profiles?.display_name ||
                    'Membro Konecta';
                  const replyAvatar = reply.profiles?.avatar_url;
                  const replyUserId = reply.user_id || (reply as any).author_id;
                  const replyTime = reply.created_at
                    ? formatDistanceToNow(new Date(reply.created_at), {
                        addSuffix: true,
                        locale: ptBR
                      })
                    : '';
                  const isAdorado = Boolean(adoros[reply.id]);

                  return (
                    <div
                      key={reply.id}
                      className="bg-white rounded-2xl border border-[#E4E6EB]/80 px-3.5 py-3 flex items-start gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (replyUserId) {
                            onSelectUser?.(replyUserId);
                            onClose();
                          }
                        }}
                        className="w-9 h-9 rounded-full bg-[#E4E6EB] overflow-hidden shrink-0 flex items-center justify-center"
                      >
                        {replyAvatar ? (
                          <img
                            src={cldAvatar(replyAvatar, 40)}
                            alt={replyAuthor}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-bold text-xs text-[#1877F2]">
                            {replyAuthor.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (replyUserId) {
                                onSelectUser?.(replyUserId);
                                onClose();
                              }
                            }}
                            className="font-bold text-[13.5px] text-[#0B1F44] hover:underline text-left"
                          >
                            {replyAuthor}
                          </button>
                          <UserBadge profile={reply.profiles} size="xs" showPlan={false} />
                          {replyTime && (
                            <span className="text-[11px] text-[#65676B]">· {replyTime}</span>
                          )}
                        </div>

                        <p className="mt-1 text-[13.5px] text-[#1C1E21] leading-snug whitespace-pre-wrap break-words">
                          <LinkifiedText text={reply.content || (reply as any).body} />
                        </p>

                        <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-[#65676B]">
                          <button
                            type="button"
                            onClick={() => handleToggleAdoro(reply.id)}
                            className={`inline-flex items-center gap-1 min-h-[28px] transition-colors ${
                              isAdorado ? 'text-[#E41E3F]' : 'hover:text-[#E41E3F]'
                            }`}
                          >
                            <Heart
                              size={13}
                              fill={isAdorado ? '#E41E3F' : 'none'}
                              strokeWidth={2}
                            />
                            <span>Adoro{isAdorado ? ' · 1' : ''}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleFocusWithMention(replyAuthor)}
                            className="min-h-[28px] hover:text-[#1877F2] transition-colors"
                          >
                            Responder
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Sticky Reply Composer */}
      <form
        onSubmit={handleSubmit}
        style={keyboardHeight > 0 ? { marginBottom: `${keyboardHeight}px` } : undefined}
        className="bg-white border-t border-[#E4E6EB] px-3 sm:px-4 py-2.5 pb-[max(10px,env(safe-area-inset-bottom,0px))] shrink-0"
      >
        <div className="max-w-2xl mx-auto flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#0B1F44] overflow-hidden shrink-0 flex items-center justify-center font-bold text-xs">
            {currentUserAvatar ? (
              <img
                src={cldAvatar(currentUserAvatar, 36)}
                alt={currentUserName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              currentUserName.charAt(0).toUpperCase()
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={`Responder a @${parentAuthor}...`}
            className="flex-1 min-h-[42px] bg-[#F0F2F5] rounded-full px-4 text-sm text-[#1C1E21] outline-none focus:ring-2 focus:ring-[#1877F2]/30"
          />

          <button
            type="submit"
            disabled={!replyText.trim() || submitting}
            aria-label="Enviar resposta"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#0B1F44] hover:bg-[#153570] text-white flex items-center justify-center shrink-0 disabled:opacity-40 transition-colors"
          >
            <Send size={17} />
          </button>
        </div>
      </form>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(screen, document.body) : screen;
};
