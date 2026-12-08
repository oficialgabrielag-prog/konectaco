import React from "react";
import { Heart, MessageCircle, Share2, Star, Play } from "lucide-react";
import { globalPlayback } from "../lib/globalPlaybackManager";
import { PostAudioPlayer } from "./PostAudioPlayer";
import { LinkifiedText, DetectedLinkCards } from "./LinkifiedText";
import "./KonectaHighlights.css";

export interface HighlightPost {
  id: string;
  is_pinned?: boolean;
  content_type?: string;
  raw_content_type?: string;
  tag?: string;
  title?: string;
  text?: string;
  author_name?: string;
  author_avatar?: string | null;
  created_at?: string;
  image_url?: string | null;
  video_url?: string | null;
  music_track_id?: string | null;
  music_track?: any;
  audio_url?: string | null;
  music_start_ms?: number | null;
  music_end_ms?: number | null;
  music_volume?: number | null;
  adoro_count?: number;
  comment_count?: number;
  share_count?: number;
  is_adored?: boolean;
  [key: string]: any;
}

export interface KonectaHighlightsProps {
  posts?: HighlightPost[];
  loading?: boolean;
  onAdore?: (post: HighlightPost) => void;
  onComment?: (post: HighlightPost) => void;
  onShare?: (post: HighlightPost) => void;
  onOpenPost?: (post: HighlightPost) => void;
  onOpenLikes?: (post: HighlightPost) => void;
  currentUserId?: string;
}

function matchesHighlightCategory(post: HighlightPost, category: string): boolean {
  if (category === "Todos") return true;
  const ct = String(post.content_type || "").trim().toLowerCase();
  const rawCt = String(post.raw_content_type || "").trim().toLowerCase();
  const cat = category.toLowerCase();

  if (ct === cat) return true;

  if (cat === "música" || cat === "musica") {
    return Boolean(post.music_track || post.audio_url);
  }
  if (cat === "comunidades") {
    return ct === "community" || rawCt === "community" || Boolean(post.community_id);
  }
  if (cat === "vídeos" || cat === "videos") {
    return ct === "video" || rawCt === "video" || Boolean(post.video_url);
  }
  if (cat === "fotos") {
    return (
      ct === "photo" ||
      ct === "image" ||
      rawCt === "photo" ||
      rawCt === "image" ||
      (Boolean(post.image_url) && !post.video_url && rawCt !== "event" && rawCt !== "community")
    );
  }
  if (cat === "eventos") {
    return ct === "event" || rawCt === "event";
  }
  return false;
}

function formatHighlightDate(dateValue?: string): string {
  if (!dateValue) return "Destaque recente";
  try {
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return "Destaque recente";
    return parsed.toLocaleDateString("pt-PT", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  } catch {
    return "Destaque recente";
  }
}

export default function KonectaHighlights({
  posts = [],
  loading = false,
  onAdore,
  onComment,
  onShare,
  onOpenPost,
  onOpenLikes
}: KonectaHighlightsProps) {
  const [filter, setFilter] = React.useState("Todos");

  const categories = [
    "Todos",
    "Fotos",
    "Música",
    "Vídeos",
    "Comunidades",
    "Eventos"
  ];

  // Recebe exclusivamente conteúdos já fixados
  // pela equipa de moderação.
  const pinnedPosts = posts.filter((post) => {
    if (post.is_pinned !== true) return false;
    return matchesHighlightCategory(post, filter);
  });

  return (
    <main className="kh-page">
      <header className="kh-heading">
        <div className="kh-heading-title">
          <div className="kh-star" aria-hidden="true">
            <Star size={26} className="text-white fill-amber-300 drop-shadow-md" />
          </div>

          <div>
            <h1>Destaques</h1>
            <p>Conteúdos selecionados pela moderação</p>
          </div>
        </div>
      </header>

      <nav className="kh-filters" aria-label="Filtrar destaques">
        {categories.map((category) => (
          <button
            key={category}
            className={filter === category ? "kh-filter active" : "kh-filter"}
            onClick={() => setFilter(category)}
            type="button"
          >
            {category}
          </button>
        ))}
      </nav>

      <section className="kh-posts">
        {loading && pinnedPosts.length === 0 ? (
          <div className="kh-empty">
            <div className="kh-empty-icon" aria-hidden="true">★</div>
            <h3>A carregar destaques...</h3>
            <p>A sincronizar os conteúdos selecionados pela moderação.</p>
          </div>
        ) : pinnedPosts.length === 0 ? (
          <div className="kh-empty">
            <div className="kh-empty-icon" aria-hidden="true">★</div>
            <h3>Ainda não há destaques</h3>
            <p>
              Quando a moderação fixar publicações relevantes,
              elas aparecerão automaticamente aqui.
            </p>
          </div>
        ) : (
          pinnedPosts.map((post) => {
            const authorName = post.author_name || "Konecta";
            const adoroCount = Number(post.adoro_count || 0);
            const commentCount = Number(post.comment_count || 0);
            const shareCount = Number(post.share_count || 0);
            const isAdored = Boolean(post.is_adored);

            return (
              <article key={post.id} className="kh-post">
                <div className="kh-post-header">
                  <div
                    className="kh-author"
                    onClick={() => onOpenPost?.(post)}
                  >
                    <div className="kh-avatar">
                      {post.author_avatar ? (
                        <img
                          src={post.author_avatar}
                          alt={authorName}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        authorName.charAt(0).toUpperCase()
                      )}
                    </div>

                    <div className="kh-author-meta">
                      <strong>{authorName}</strong>
                      <span>
                        {formatHighlightDate(post.created_at)}
                      </span>
                    </div>
                  </div>

                  <span className="kh-pin">
                    ★ {post.tag || "Fixado pela moderação"}
                  </span>
                </div>

                {post.title && post.title !== post.text && (
                  <h2
                    className="kh-post-title"
                    onClick={() => onOpenPost?.(post)}
                  >
                    {post.title}
                  </h2>
                )}

                {post.text && (
                  <>
                    <p
                      className="kh-post-content"
                      onClick={() => onOpenPost?.(post)}
                    >
                      <LinkifiedText text={post.text} />
                    </p>
                    <DetectedLinkCards text={post.text} maxCards={1} className="mt-2" />
                  </>
                )}

                {(post.music_track || post.audio_url) && (
                  <div className="kh-post-audio">
                    <PostAudioPlayer
                      postId={post.id}
                      track={post.music_track}
                      audioUrl={post.audio_url}
                      coverUrl={post.image_url || undefined}
                      hasImage={Boolean(post.image_url)}
                      startMs={post.music_start_ms}
                      endMs={post.music_end_ms}
                      volume={post.music_volume}
                    />
                  </div>
                )}

                {post.image_url && !post.video_url && (
                  <img
                    className="kh-post-image"
                    src={post.image_url}
                    alt={post.title || "Conteúdo em destaque"}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onClick={() => onOpenPost?.(post)}
                  />
                )}

                {post.video_url && (
                  <video
                    className="kh-post-video"
                    src={post.video_url}
                    poster={post.image_url || undefined}
                    controls
                    playsInline
                    onPlay={(e) => {
                      globalPlayback.play({
                        id: `highlight-video-${post.id}`,
                        type: 'post_video',
                        element: e.currentTarget,
                        onPause: () => {
                          try { e.currentTarget.pause(); } catch {}
                        },
                      });
                    }}
                    onPause={() => {
                      globalPlayback.pause(`highlight-video-${post.id}`);
                    }}
                  />
                )}

                <div className="kh-stats">
                  <button
                    type="button"
                    onClick={() => adoroCount > 0 && onOpenLikes?.(post)}
                    className={`kh-stats-adoro ${adoroCount > 0 && onOpenLikes ? 'cursor-pointer hover:underline' : 'cursor-default'}`}
                    style={{ background: 'transparent', border: 0, padding: 0 }}
                  >
                    <Heart
                      size={14}
                      fill={adoroCount > 0 || isAdored ? "#E41E3F" : "none"}
                      color={adoroCount > 0 || isAdored ? "#E41E3F" : "#65676B"}
                    />
                    <span>{adoroCount} adoros</span>
                  </button>

                  <div className="kh-stats-right">
                    <span>{commentCount} comentários</span>
                    <span>{shareCount} partilhas</span>
                  </div>
                </div>

                <div className="kh-actions">
                  <button
                    type="button"
                    className={isAdored ? "adored" : undefined}
                    onClick={() => onAdore?.(post)}
                    aria-label={isAdored ? "Desadorar" : "Adoro"}
                    title={isAdored ? "Desadorar" : "Adoro"}
                  >
                    <Heart
                      size={19}
                      fill={isAdored ? "#E41E3F" : "none"}
                      color={isAdored ? "#E41E3F" : "currentColor"}
                    />
                    {adoroCount > 0 && <span className="tabular-nums">{adoroCount}</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => onComment?.(post)}
                    aria-label="Comentários"
                    title="Comentários"
                  >
                    <MessageCircle size={19} />
                    {commentCount > 0 && <span className="tabular-nums">{commentCount}</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => onShare?.(post)}
                    aria-label="Partilhar"
                    title="Partilhar"
                  >
                    <Share2 size={18} />
                    <span>Partilhar</span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
