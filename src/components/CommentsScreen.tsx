import React, { useState } from "react";
import {
  ArrowLeft,
  Heart,
  MessageCircle,
  Send,
  AtSign,
  X,
  MoreHorizontal,
  CornerDownRight,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  Loader2,
  Users
} from "lucide-react";
import { LinkifiedText } from "./LinkifiedText";

export type CommentReplyItem = {
  id: string;
  user_id: string;
  user_name: string;
  avatar_url?: string | null;
  text: string;
  content?: string;
  created_at: string;
  likes_count?: number;
  is_liked?: boolean;
  liked_by_me?: boolean;
};

export type CommentThreadItem = CommentReplyItem & {
  replies?: CommentReplyItem[];
};

export type MentionUser = {
  id: string;
  name: string;
  username?: string | null;
  avatar_url?: string | null;
};

export type CommentsPostContext = {
  id: string;
  author_id?: string;
  user_name?: string;
  avatar_url?: string | null;
  description?: string | null;
  text?: string | null;
  user?: {
    name?: string;
    avatar_url?: string | null;
  };
};

export default function CommentsScreen({
  post,
  currentUser,
  comments = [],
  users = [],
  loading = false,
  submitting = false,
  onBack,
  onComment,
  onReply,
  onLikeComment,
  onDeleteComment,
  onSelectUser,
  onMention,
  readOnly = false
}: {
  post?: CommentsPostContext;
  currentUser?: any;
  comments?: CommentThreadItem[];
  users?: MentionUser[];
  loading?: boolean;
  submitting?: boolean;
  onBack?: () => void;
  onComment?: any;
  onReply?: any;
  onLikeComment?: any;
  onDeleteComment?: any;
  onSelectUser?: (userId: string) => void;
  onMention?: (user: MentionUser) => void;
  readOnly?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [replyTo, setReplyTo] = useState<any>(null);
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentName =
    currentUser?.display_name ||
    currentUser?.full_name ||
    currentUser?.name ||
    "Utilizador";
  const currentAvatar = currentUser?.avatar_url || null;

  const Avatar = ({ src, name, size = 42 }: { src?: string | null; name?: string; size?: number }) => {
    const initial = (name || "U").charAt(0).toUpperCase();
    const inner = src ? (
      <img src={src} alt={name || ""} className="w-full h-full object-cover" />
    ) : (
      initial
    );

    return (
      <div className="comment-avatar" style={{ width: size, height: size }}>
        {inner}
      </div>
    );
  };

  const filteredUsers = users.filter(user =>
    (user.name || "").toLowerCase().includes(
      (mentionSearch || "").toLowerCase()
    )
  ).slice(0, 5);

  const handleChange = (value: string) => {
    setMessage(value);
    const match = value.match(/@([a-zA-Z0-9_]*)$/);
    setMentionSearch(match ? match[1] : null);
  };

  const insertMention = (user: MentionUser) => {
    setMessage(old =>
      old.replace(
        /@([a-zA-Z0-9_]*)$/,
        `@${user.username || user.name} `
      )
    );
    setMentionSearch(null);
    onMention?.(user);
  };

  const sendMessage = async () => {
    if (!message.trim()) return;

    if (replyTo) {
      if (onReply) {
        await onReply(replyTo.id, message.trim());
      }
    } else {
      if (onComment) {
        await onComment(message.trim());
      }
    }

    setMessage("");
    setReplyTo(null);
    setMentionSearch(null);
  };

  const toggleReplies = (id: string) => {
    setExpandedReplies(old => ({
      ...old,
      [id]: !old[id]
    }));
  };

  const timeLabel = (date: string) => {
    if (!date) return "Agora";

    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "Agora";

    return parsed.toLocaleDateString("pt-PT", {
      day: "numeric",
      month: "short"
    });
  };

  const handleCopyComment = async (id: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {}
    setOpenMenuId(null);
  };

  const renderComment = (comment: CommentThreadItem, isReply = false): React.ReactNode => {
    const replies = comment.replies || [];
    const expanded = expandedReplies[comment.id];
    const isMenuOpen = openMenuId === comment.id;
    const isOwn = Boolean(currentUser?.id && comment.user_id === currentUser.id);
    const replyTargetId = comment.id;
    const isLiked = comment.is_liked || comment.liked_by_me;
    const likesCount = comment.likes_count || 0;
    const commentText = comment.text || comment.content || "";

    return (
      <div className={`comment-item ${isReply ? "reply-item" : ""}`} key={comment.id}>
        <div onClick={() => comment.user_id && onSelectUser?.(comment.user_id)} className="cursor-pointer">
          <Avatar
            src={comment.avatar_url}
            name={comment.user_name}
            size={isReply ? 36 : 42}
          />
        </div>

        <div className="comment-content">
          <div className="comment-bubble relative">
            <div className="flex items-center justify-between gap-2">
              <strong
                onClick={() => comment.user_id && onSelectUser?.(comment.user_id)}
                className="cursor-pointer hover:underline"
              >
                {comment.user_name || "Utilizador"}
              </strong>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setOpenMenuId(prev => (prev === comment.id ? null : comment.id))}
                  className="p-1 rounded-full text-[#7C8597] hover:text-[#172033] hover:bg-black/5 transition-colors cursor-pointer"
                >
                  <MoreHorizontal size={15} />
                </button>

                {isMenuOpen && (
                  <div className="absolute right-0 top-7 z-30 w-44 bg-white border border-[#E4E8F0] rounded-xl shadow-lg py-1 text-left">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setReplyTo({ id: replyTargetId, user_name: comment.user_name });
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold text-[#172033] hover:bg-[#F5F7FA] flex items-center gap-2 cursor-pointer"
                    >
                      <CornerDownRight size={14} className="text-[#1769E8]" />
                      Responder
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyComment(comment.id, commentText)}
                      className="w-full px-3 py-2 text-xs font-semibold text-[#172033] hover:bg-[#F5F7FA] flex items-center gap-2 cursor-pointer"
                    >
                      <Copy size={14} className="text-[#6E7789]" />
                      {copiedId === comment.id ? "Copiado!" : "Copiar texto"}
                    </button>
                    {isOwn && onDeleteComment && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          void onDeleteComment(comment.id);
                        }}
                        className="w-full px-3 py-2 text-xs font-semibold text-[#E41E3F] hover:bg-[#FFF5F6] flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 size={14} />
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <p>
              <LinkifiedText text={commentText} />
            </p>
          </div>

          <div className="comment-actions">
            <span>{timeLabel(comment.created_at)}</span>

            <button onClick={() => onLikeComment?.(comment.id || comment)}>
              <Heart
                size={14}
                fill={isLiked ? "#1877F2" : "none"}
                color={isLiked ? "#1877F2" : "currentColor"}
              />
              <span>Adoro {likesCount}</span>
            </button>

            {!readOnly && (
              <button onClick={() => setReplyTo({ id: comment.id, user_name: comment.user_name })}>
                Responder
              </button>
            )}
          </div>

          {replies.length > 0 && !isReply && (
            <>
              <button
                className="show-replies"
                onClick={() => toggleReplies(comment.id)}
              >
                {expanded ? "Ocultar respostas" :
                  `Ver ${replies.length} ${replies.length === 1 ? "resposta" : "respostas"}`}
              </button>

              {expanded && (
                <div className="replies-container">
                  {replies.map((reply: any) => renderComment(reply, true))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="comments-screen"
      onClick={() => {
        if (openMenuId) setOpenMenuId(null);
      }}
    >

      <style>{`
        .comments-screen {
          position: fixed;
          inset: 0;
          z-index: 210;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          min-height: 100dvh;
          background: #fff;
          color: #172033;
          font-family: Inter, Arial, sans-serif;
          padding-bottom: 96px;
        }

        .comments-header {
          position: sticky;
          top: 0;
          z-index: 20;
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 16px;
          border-bottom: 1px solid #edf0f4;
          background: #fff;
        }

        .back-button {
          width: 48px;
          height: 48px;
          border: 0;
          border-radius: 50%;
          background: #f1f3f6;
          color: #172033;
          display: grid;
          place-items: center;
          flex-shrink: 0;
          cursor: pointer;
        }

        .comments-header h2 {
          margin: 0;
          font-size: 20px;
          font-weight: 750;
        }

        .comments-header p {
          margin: 4px 0 0;
          color: #778294;
          font-size: 13px;
        }

        .post-context {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 20px 17px;
          background: #fafbfc;
          border-bottom: 1px solid #edf0f4;
        }

        .comment-avatar {
          flex-shrink: 0;
          border-radius: 50%;
          background: #1877ed;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          font-weight: 700;
          overflow: hidden;
        }

        .comment-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .post-context strong {
          display: block;
          font-size: 15px;
        }

        .post-context p {
          color: #737e90;
          margin: 4px 0 0;
          font-size: 13px;
        }

        .comments-list {
          padding: 20px 16px;
        }

        .comment-item {
          display: flex;
          gap: 11px;
          align-items: flex-start;
          margin-bottom: 22px;
        }

        .comment-content {
          flex: 1;
          min-width: 0;
        }

        .comment-bubble {
          display: inline-block;
          max-width: 100%;
          padding: 10px 13px;
          border-radius: 14px;
          background: #f1f3f6;
        }

        .comment-bubble strong {
          display: block;
          font-size: 14px;
          margin-bottom: 5px;
        }

        .comment-bubble p {
          margin: 0;
          font-size: 14px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .comment-actions {
          display: flex;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          padding: 7px 5px 0;
          font-size: 12px;
          color: #788394;
        }

        .comment-actions button {
          display: flex;
          align-items: center;
          gap: 5px;
          border: 0;
          background: transparent;
          color: #697587;
          font-size: 12px;
          font-weight: 650;
          padding: 0;
          cursor: pointer;
        }

        .show-replies {
          border: 0;
          background: transparent;
          color: #1877ed;
          font-size: 12px;
          font-weight: 700;
          padding: 11px 4px 0;
          cursor: pointer;
        }

        .replies-container {
          margin: 13px 0 0 9px;
          padding-left: 13px;
          border-left: 2px solid #e5edfa;
        }

        .reply-item {
          margin-bottom: 15px;
        }

        .reply-item .comment-bubble {
          background: #f5f7fa;
        }

        .empty-comments {
          min-height: 48vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 25px;
        }

        .empty-icon {
          width: 92px;
          height: 92px;
          border-radius: 50%;
          background: #f0f6ff;
          color: #1877ed;
          display: grid;
          place-items: center;
          margin-bottom: 19px;
        }

        .empty-comments h3 {
          font-size: 19px;
          margin: 0 0 12px;
          font-weight: 750;
        }

        .empty-comments p {
          max-width: 390px;
          color: #7b8493;
          font-size: 15px;
          line-height: 1.6;
          margin: 0;
        }

        .comment-composer {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 220;
          background: white;
          border-top: 1px solid #edf0f4;
          padding: 12px 15px max(12px, env(safe-area-inset-bottom));
        }

        .reply-indicator {
          display: flex;
          justify-content: space-between;
          align-items: center;
          color: #1877ed;
          background: #f0f6ff;
          border-radius: 9px;
          padding: 8px 11px;
          margin-bottom: 9px;
          font-size: 12px;
        }

        .reply-indicator button {
          border: 0;
          background: transparent;
          color: #1877ed;
          cursor: pointer;
        }

        .composer-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .composer-input {
          flex: 1;
          display: flex;
          align-items: center;
          min-width: 0;
          height: 49px;
          background: #f1f3f6;
          border-radius: 28px;
          padding: 0 14px;
        }

        .composer-input input {
          flex: 1;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          font-size: 15px;
          color: #172033;
        }

        .composer-input input::placeholder {
          color: #929baa;
        }

        .send-button {
          width: 49px;
          height: 49px;
          border: 0;
          border-radius: 50%;
          background: #1877ed;
          color: white;
          display: grid;
          place-items: center;
          cursor: pointer;
        }

        .send-button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .mention-list {
          position: absolute;
          bottom: 75px;
          left: 65px;
          right: 65px;
          background: white;
          border: 1px solid #e4eaf2;
          border-radius: 13px;
          box-shadow: 0 5px 20px rgba(0,0,0,.12);
          overflow: hidden;
          z-index: 30;
        }

        .mention-option {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 10px;
          border: 0;
          border-bottom: 1px solid #edf0f4;
          background: white;
          text-align: left;
          cursor: pointer;
        }
      `}</style>

      {/* CABEÇALHO */}
      <header className="comments-header">
        <button type="button" className="back-button" onClick={onBack}>
          <ArrowLeft size={25} />
        </button>

        <div>
          <h2>Comentários</h2>
          <p>Conversa e interação da comunidade</p>
        </div>
      </header>

      {/* PUBLICAÇÃO */}
      {post && (
        <div className="post-context">
          <div onClick={() => post.author_id && onSelectUser?.(post.author_id)} className="cursor-pointer">
            <Avatar
              src={post?.avatar_url || post?.user?.avatar_url}
              name={post?.user_name || post?.user?.name}
              size={49}
            />
          </div>

          <div>
            <strong
              onClick={() => post.author_id && onSelectUser?.(post.author_id)}
              className="cursor-pointer hover:underline"
            >
              {post?.user_name || post?.user?.name || "Utilizador"}
            </strong>
            <p>
              {post?.description || post?.text ? (
                <LinkifiedText text={post?.description || post?.text || ""} />
              ) : (
                "Vídeo da comunidade KONNECTA"
              )}
            </p>
          </div>
        </div>
      )}

      {/* COMENTÁRIOS E RESPOSTAS */}
      {loading && comments.length === 0 ? (
        <div className="empty-comments">
          <div className="empty-icon">
            <Loader2 size={36} className="animate-spin text-[#1877ED]" />
          </div>
          <h3>A carregar comentários...</h3>
          <p>A buscar a conversa da comunidade.</p>
        </div>
      ) : comments.length > 0 ? (
        <div className="comments-list">
          {comments.map(comment => renderComment(comment))}
        </div>
      ) : (
        <div className="empty-comments">
          <div className="empty-icon">
            <MessageCircle size={43} />
          </div>

          <h3>Ainda sem comentários</h3>

          <p>
            Começa a conversa e partilha a tua opinião com a comunidade!
          </p>
        </div>
      )}

      {/* CAMPO DE COMENTÁRIO */}
      <div className="comment-composer">
        {readOnly ? (
          <p className="text-center text-sm text-[#7B8493] py-3">
            Este vídeo está a aguardar aprovação. Poderás comentar depois de ser publicado.
          </p>
        ) : (
        <>
        {replyTo && (
          <div className="reply-indicator">
            <span>
              Respondendo a {replyTo.user_name || "comentário"}
            </span>

            <button type="button" onClick={() => setReplyTo(null)}>
              <X size={17} />
            </button>
          </div>
        )}

        <div className="composer-row">
          <Avatar
            src={currentUser?.avatar_url}
            name={currentUser?.name || currentUser?.full_name}
            size={39}
          />

          <div className="composer-input">
            <input
              value={message}
              onChange={event => handleChange(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                replyTo
                  ? "Escreve uma resposta..."
                  : "Escreva um comentário..."
              }
            />

            <AtSign size={21} color="#8994a5" />
          </div>

          <button
            type="button"
            className="send-button"
            onClick={sendMessage}
            disabled={!message.trim() || submitting}
            aria-label="Enviar comentário"
          >
            {submitting ? <Loader2 size={20} className="animate-spin" /> : <Send size={21} />}
          </button>
        </div>

        {mentionSearch !== null && filteredUsers.length > 0 && (
          <div className="mention-list">
            {filteredUsers.map(user => (
              <button
                key={user.id}
                type="button"
                className="mention-option"
                onClick={() => insertMention(user)}
              >
                <Avatar
                  src={user.avatar_url}
                  name={user.name}
                  size={32}
                />
                {user.name}
              </button>
            ))}
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}
