import React, { useState } from "react";
import {
  Video,
  Heart,
  MessageCircle,
  Share2,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  Play,
  BarChart3,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePublicMediaUrl } from "../lib/mediaStorage";
import { PromotePostButton } from "./PromotePostButton";
import { ensurePromotionBackingPost } from "../lib/promotionHelper";

export interface DashboardVideoItem {
  id: string;
  post_id?: string | null;
  user_id?: string;
  author_id?: string;
  video_url?: string;
  url?: string;
  thumbnail_url?: string | null;
  cover_url?: string | null;
  caption?: string;
  posts?: { body?: string } | null;
  view_count?: number;
  views_count?: number;
  likes_count?: number;
  comments_count?: number;
  shares_count?: number;
  created_at?: string;
  music_track_id?: string | null;
  music_volume?: number;
  original_audio_volume?: number;
}

interface MyVideosDashboardProps {
  videos: DashboardVideoItem[];
  supabase?: SupabaseClient;
  currentUser?: { id?: string } | null;
  onPublish?: () => void;
  onOpenVideo?: (video: any) => void;
  onEdit?: (video: any) => void;
  onDelete?: (video: any) => void;
}

export default function MyVideosDashboard({
  videos = [],
  supabase,
  currentUser,
  onPublish,
  onOpenVideo,
  onEdit,
  onDelete,
}: MyVideosDashboardProps) {
  const [selectedMenu, setSelectedMenu] = useState<string | null>(null);

  const ownVideos = videos.filter(
    (video) => (video.user_id || video.author_id) === currentUser?.id
  );

  const totals = ownVideos.reduce(
    (acc, video) => ({
      likes: acc.likes + Number(video.likes_count ?? 0),
      comments: acc.comments + Number(video.comments_count ?? 0),
      shares: acc.shares + Number(video.shares_count ?? 0),
    }),
    { likes: 0, comments: 0, shares: 0 }
  );

  const stats = [
    { icon: Video, label: "Vídeos", value: ownVideos.length },
    { icon: Heart, label: "Adoro", value: totals.likes },
    { icon: MessageCircle, label: "Comentários", value: totals.comments },
    { icon: Share2, label: "Partilhas", value: totals.shares },
  ];

  return (
    <div className="pt-4 pb-8">
      {/* CABEÇALHO DO ESTÚDIO DO CRIADOR */}
      <section className="px-4 pb-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-[#1877ED] uppercase tracking-wider">
                Área do criador
              </p>
              <span className="text-[11px] font-bold text-[#1877ED] bg-[#E7F3FF] px-2 py-0.5 rounded-md">
                Estúdio
              </span>
            </div>
            <h2 className="text-2xl font-extrabold mt-1 text-[#172033]">
              Meus vídeos
            </h2>
            <p className="text-sm text-[#65676B] mt-1">
              Acompanha o desempenho das tuas publicações.
            </p>
          </div>

          <button
            type="button"
            onClick={onPublish}
            className="bg-[#1877ED] hover:bg-[#0866D1] text-white rounded-xl px-4 py-3 flex items-center gap-2 text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus size={19} />
            <span>Publicar</span>
          </button>
        </div>
      </section>

      {/* ESTATÍSTICAS */}
      <section className="px-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map((item, index) => (
          <div
            key={index}
            className="bg-white rounded-2xl p-4 border border-[#E4E6EB] shadow-xs"
          >
            <div className="w-9 h-9 rounded-xl bg-[#E7F3FF] flex items-center justify-center">
              <item.icon size={19} className="text-[#1877ED]" />
            </div>
            <p className="text-xl font-extrabold mt-3 tabular-nums text-[#172033]">
              {item.value.toLocaleString("pt-PT")}
            </p>
            <p className="text-xs text-[#65676B] mt-1">{item.label}</p>
          </div>
        ))}
      </section>

      {/* RESUMO */}
      <section className="px-4 mt-6">
        <div className="bg-white rounded-2xl p-4 border border-[#E4E6EB] flex items-center gap-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#E7F3FF] flex items-center justify-center shrink-0">
            <BarChart3 size={23} className="text-[#1877ED]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm text-[#172033]">Desempenho geral</p>
            <p className="text-xs text-[#65676B] mt-1">
              {totals.likes.toLocaleString("pt-PT")} adoros ·{" "}
              {totals.comments.toLocaleString("pt-PT")} comentários ·{" "}
              {totals.shares.toLocaleString("pt-PT")} partilhas
            </p>
          </div>
        </div>
      </section>

      {/* LISTA DE VÍDEOS */}
      <section className="px-4 mt-7">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-extrabold text-lg text-[#172033]">As tuas publicações</h3>
          <span className="text-xs text-[#65676B] font-medium tabular-nums">
            {ownVideos.length} {ownVideos.length === 1 ? "vídeo" : "vídeos"}
          </span>
        </div>

        {ownVideos.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-[#E4E6EB]">
            <Video size={42} className="mx-auto text-[#65676B]/40" />
            <h4 className="font-bold mt-4 text-[#172033]">Ainda não publicaste vídeos</h4>
            <p className="text-sm text-[#65676B] mt-2">
              Os teus vídeos e respetivas estatísticas aparecerão aqui.
            </p>
            <button
              type="button"
              onClick={onPublish}
              className="mt-5 bg-[#1877ED] hover:bg-[#0866D1] text-white rounded-xl px-5 py-3 text-sm font-bold transition-colors cursor-pointer"
            >
              Publicar primeiro vídeo
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {ownVideos.map((video) => {
              const resolvedThumb =
                resolvePublicMediaUrl(video.thumbnail_url || video.cover_url) || null;
              const resolvedVideoUrl =
                resolvePublicMediaUrl(video.video_url || video.url) ||
                video.video_url ||
                video.url ||
                "";
              const likes = video.likes_count ?? 0;
              const comments = video.comments_count ?? 0;
              const shares = video.shares_count ?? 0;

              return (
                <article
                  key={video.id}
                  className="bg-white rounded-2xl p-3 border border-[#E4E6EB] shadow-xs"
                >
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenVideo?.(video)}
                      aria-label={`Reproduzir ${video.caption || "vídeo"}`}
                      className="w-24 h-32 rounded-xl bg-[#0B1F44] overflow-hidden relative shrink-0 cursor-pointer group"
                    >
                      {resolvedThumb ? (
                        <img
                          src={resolvedThumb}
                          alt={video.caption || "Miniatura do vídeo"}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <video
                          src={`${resolvedVideoUrl}#t=0.1`}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      )}
                      <span className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <Play size={25} fill="white" className="text-white drop-shadow" />
                      </span>
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-sm line-clamp-2 text-[#172033]">
                          {video.caption || video.posts?.body || "Vídeo sem descrição"}
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMenu(selectedMenu === video.id ? null : video.id)
                          }
                          aria-label="Opções do vídeo"
                          className="p-1.5 rounded-lg text-[#65676B] hover:bg-[#F4F6FA] hover:text-[#172033] shrink-0 cursor-pointer"
                        >
                          <MoreHorizontal size={21} />
                        </button>
                      </div>

                      <p className="text-[11px] text-[#65676B] mt-1">
                        {video.created_at
                          ? new Date(video.created_at).toLocaleDateString("pt-PT")
                          : "Publicação"}
                      </p>

                      <div className="flex items-center gap-4 flex-wrap mt-4">
                        <span className="flex items-center gap-1.5 text-xs text-[#65676B] tabular-nums">
                          <Heart size={15} className="text-[#E41E3F]" /> {likes} Adoro
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-[#65676B] tabular-nums">
                          <MessageCircle size={15} className="text-[#1877ED]" /> {comments}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-[#65676B] tabular-nums">
                          <Share2 size={15} className="text-[#1877ED]" /> {shares}
                        </span>
                      </div>

                      {supabase && (
                        <div className="mt-3 pt-2.5 border-t border-[#F0F2F5] flex items-center justify-between gap-2 flex-wrap">
                          <PromotePostButton
                            supabase={supabase}
                            postId={video.post_id || undefined}
                            targetType="video"
                            targetId={video.id}
                            variant="compact"
                            buttonLabel="Promover vídeo"
                            modalTitle="Promover vídeo"
                            benefitText="O teu vídeo ganha prioridade na página de Destaques e no rodapé da plataforma KONECTA."
                            ensurePostId={() =>
                              ensurePromotionBackingPost(supabase, {
                                targetType: "video",
                                targetId: video.id,
                                existingPostId: video.post_id,
                                title: video.caption || video.posts?.body || "Vídeo na KONECTA",
                                summary: video.caption || video.posts?.body || "",
                                imageUrl: resolvedThumb || resolvedVideoUrl,
                              })
                            }
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedMenu === video.id && (
                    <div className="mt-3 pt-3 border-t border-[#E4E6EB] flex items-center gap-5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMenu(null);
                          onEdit?.(video);
                        }}
                        className="flex items-center gap-2 text-sm text-[#1877ED] hover:text-[#0866D1] font-semibold cursor-pointer"
                      >
                        <Pencil size={16} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMenu(null);
                          onDelete?.(video);
                        }}
                        className="flex items-center gap-2 text-sm text-[#E41E3F] hover:opacity-80 font-semibold cursor-pointer"
                      >
                        <Trash2 size={16} />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
