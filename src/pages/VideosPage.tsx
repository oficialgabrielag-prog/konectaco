import React, { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Search,
  Play,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Music2,
  Plus,
  Video,
  X,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { uploadMedia } from "../lib/cloudinary";
import { resolvePublicMediaUrl } from "../lib/mediaStorage";
import { globalPlayback } from "../lib/globalPlaybackManager";
import { d1Client } from "../lib/d1Client";
import { useUI } from "../context/UIContext";
import { UserBadge } from "../components/UserBadges";
import { ModernPublishProgressModal } from "../components/ModernPublishProgressModal";
import { ContentMenu, PinnedFooterIndicator } from "../components/ContentMenu";
import { PromotePostButton } from "../components/PromotePostButton";
import { ensurePromotionBackingPost } from "../lib/promotionHelper";
import FullScreenVideoPlayer from "../components/FullScreenVideoPlayer";
import MyVideosDashboard from "../components/MyVideosDashboard";
import PublishVideoScreen, { PublishVideoPayload } from "../components/PublishVideoScreen";
import CommentsScreen, {
  CommentThreadItem,
  MentionUser,
} from "../components/CommentsScreen";
import type { Profile } from "../types";
import { LinkifiedText } from "../components/LinkifiedText";
import "./VideosPage.css";

type MusicTrack = {
  id: string;
  title: string;
  artist: string | null;
  audio_url: string;
  duration_ms: number | null;
};

type AuthorInfo = {
  id: string;
  user_id: string;
  full_name: string;
  display_name?: string;
  username?: string;
  avatar_url?: string;
  province?: string;
  is_verified?: boolean;
  badge_type?: Profile["badge_type"];
};

type VideoItem = {
  id: string;
  post_id: string | null;
  post_status?: string;
  author_id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string | null;
  duration_ms: number | null;
  duration: string;
  width?: number | null;
  height?: number | null;
  aspect_ratio?: string | null;
  music_track_id: string | null;
  music_volume: number;
  original_audio_volume: number;
  view_count: number;
  views_count: number;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  is_liked: boolean;
  is_saved: boolean;
  created_at: string;
  caption: string;
  posts: { body: string } | null;
  music_tracks: MusicTrack | null;
  author: AuthorInfo;
};

type Props = {
  supabase: SupabaseClient;
  user?: any;
  onOpenAuth?: () => void;
  onSelectUser?: (userId: string) => void;
  initialVideoId?: string | null;
};

type FilterLabel = "Todos" | "Seguindo" | "Mais recentes" | "Com música";
type ViewMode = "explorar" | "meus";
type FullscreenOrientation = "vertical" | "horizontal";

const FILTERS: FilterLabel[] = [
  "Todos",
  "Seguindo",
  "Mais recentes",
  "Com música",
];

function formatDurationMs(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return "";
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function probeLocalVideoMetadata(
  file: File
): Promise<{ durationSec: number | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    let settled = false;
    const finish = (res: { durationSec: number | null; width: number | null; height: number | null }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(res);
    };
    const timer = window.setTimeout(
      () => finish({ durationSec: null, width: null, height: null }),
      3000
    );
    el.onloadedmetadata = () => {
      finish({
        durationSec: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null,
        width: el.videoWidth || null,
        height: el.videoHeight || null,
      });
    };
    el.onerror = () => finish({ durationSec: null, width: null, height: null });
    el.src = url;
  });
}

function isVerticalVideo(video: VideoItem): boolean {
  if (video.width && video.height) {
    return video.height > video.width;
  }
  const ratio = String(video.aspect_ratio || "").trim();
  if (ratio.includes(":")) {
    const [w, h] = ratio.split(":").map(Number);
    if (w > 0 && h > 0) return h > w;
  }
  return true;
}

export default function VideosPage({
  supabase,
  user,
  onOpenAuth,
  onSelectUser,
  initialVideoId,
}: Props) {
  const { showToast, openShareSheet } = useUI();

  const [currentUserId, setCurrentUserId] = useState<string | null>(user?.id || null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [music, setMusic] = useState<MusicTrack[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // UI tabs, search, filters
  const [view, setView] = useState<ViewMode>("explorar");
  const [activeTab, setActiveTab] = useState<FilterLabel>("Todos");
  const [search, setSearch] = useState("");

  // Composer & upload progress
  const [showComposer, setShowComposer] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishDone, setPublishDone] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Fullscreen Player & Comments Modal
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [fullscreenOrientation, setFullscreenOrientation] =
    useState<FullscreenOrientation>("vertical");
  const [commentsTarget, setCommentsTarget] = useState<VideoItem | null>(null);
  const handledInitialVideoRef = useRef<string | null>(null);

  // Studio Edit & Delete Modals
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editMusicId, setEditMusicId] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingVideo, setDeletingVideo] = useState<VideoItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user?.id) {
      setCurrentUserId(user.id);
    } else {
      supabase.auth.getUser().then(({ data }) => {
        if (data?.user?.id) setCurrentUserId(data.user.id);
      });
    }
    d1Client
      .isAdmin()
      .then((adm: any) => setIsAdminUser(Boolean(adm)))
      .catch(() => setIsAdminUser(false));
  }, [user?.id, supabase]);

  useEffect(() => {
    if (!initialVideoId || videos.length === 0) return;
    if (handledInitialVideoRef.current === initialVideoId) return;
    const match = videos.find((v) => v.id === initialVideoId || v.post_id === initialVideoId);
    if (match) {
      handledInitialVideoRef.current = initialVideoId;
      globalPlayback.stopAll();
      setFullscreenOrientation(isVerticalVideo(match) ? "vertical" : "horizontal");
      setActiveVideo(match);
    }
  }, [initialVideoId, videos]);

  async function loadVideos(manualRefresh = false) {
    if (manualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const { data: authData } = await supabase.auth.getUser();
      const uid = user?.id || authData?.user?.id || null;
      if (uid && uid !== currentUserId) setCurrentUserId(uid);

      let query = supabase
        .from("videos")
        .select(`
          id,
          post_id,
          author_id,
          video_url,
          thumbnail_url,
          duration_ms,
          width,
          height,
          aspect_ratio,
          music_track_id,
          music_volume,
          original_audio_volume,
          view_count,
          created_at,
          posts!videos_post_id_fkey(
            id,
            body,
            visibility,
            status,
            post_reactions(user_id),
            post_comments(id, status)
          ),
          music_tracks!videos_music_track_id_fkey(
            id,
            title,
            artist,
            audio_url,
            duration_ms
          )
        `)
        .order("created_at", { ascending: false });

      query = query.or(
        "status.is.null,status.eq.published,status.eq.approved,status.eq.review,status.eq.pending"
      );

      const { data, error: videosErr } = await query;
      if (videosErr) {
        console.error('Erro ao carregar vídeos:', videosErr);
        throw videosErr;
      }

      const rawRows = (data || []) as any[];
      const authorIds = Array.from(
        new Set(rawRows.map((row) => row.author_id).filter(Boolean))
      );

      const profilesMap: Record<string, AuthorInfo> = {};

      const resolveProfileName = (p: any): string => {
        const candidates = [p?.display_name, p?.full_name, p?.name, p?.username];
        for (const c of candidates) {
          if (typeof c === "string" && c.trim().length > 0) return c.trim();
        }
        return "";
      };

      if (authorIds.length > 0) {
        const { data: profsByUserId } = await supabase
          .from("profiles")
          .select("*")
          .in("user_id", authorIds);

        (profsByUserId || []).forEach((p: any) => {
          const pid = p.user_id || p.id;
          const name = resolveProfileName(p);
          const mapped: AuthorInfo = {
            id: pid,
            user_id: pid,
            full_name: name || (p.username ? `@${p.username}` : "Utilizador"),
            display_name: p.display_name || name || undefined,
            username: p.username || undefined,
            avatar_url: p.avatar_url || undefined,
            province: p.province || undefined,
            is_verified: Boolean(p.is_verified),
            badge_type: p.badge_type || undefined,
          };
          if (p.user_id) profilesMap[p.user_id] = mapped;
          if (p.id) profilesMap[p.id] = mapped;
        });

        const missingIds = authorIds.filter((id) => !profilesMap[id]);
        if (missingIds.length > 0) {
          const { data: profsById } = await supabase
            .from("profiles")
            .select("*")
            .in("id", missingIds);

          (profsById || []).forEach((p: any) => {
            const pid = p.user_id || p.id;
            const name = resolveProfileName(p);
            const mapped: AuthorInfo = {
              id: pid,
              user_id: pid,
              full_name: name || (p.username ? `@${p.username}` : "Utilizador"),
              display_name: p.display_name || name || undefined,
              username: p.username || undefined,
              avatar_url: p.avatar_url || undefined,
              province: p.province || undefined,
              is_verified: Boolean(p.is_verified),
              badge_type: p.badge_type || undefined,
            };
            if (p.user_id) profilesMap[p.user_id] = mapped;
            if (p.id) profilesMap[p.id] = mapped;
          });
        }
      }

      // Fetch user's saved posts, following list, and real share counts in parallel
      const savedPostIds = new Set<string>();
      const nextFollowing = new Set<string>();
      const postIds = rawRows
        .map((r) => r.post_id || (Array.isArray(r.posts) ? r.posts[0]?.id : r.posts?.id))
        .filter(Boolean) as string[];

      const [savesRes, followsRes, shareCountsMap] = await Promise.all([
        uid
          ? supabase.from("saved_posts").select("post_id").eq("user_id", uid)
          : Promise.resolve({ data: [] as any[] }),
        uid
          ? supabase.from("follows").select("following_id").eq("follower_id", uid)
          : Promise.resolve({ data: [] as any[] }),
        postIds.length > 0
          ? d1Client.shares.getCounts("post", postIds)
          : Promise.resolve({} as Record<string, number>),
      ]);

      (savesRes.data || []).forEach((s: any) => {
        if (s.post_id) savedPostIds.add(s.post_id);
      });
      (followsRes.data || []).forEach((f: any) => {
        if (f.following_id) nextFollowing.add(f.following_id);
      });
      setFollowingIds(nextFollowing);

      const hydratedVideos: VideoItem[] = rawRows
        .filter((row) => {
          const rowStatus = String(row.status || "published").toLowerCase();
          if (rowStatus === "removed" || rowStatus === "rejected" || rowStatus === "blocked") {
            return false;
          }
          const postObj = Array.isArray(row.posts) ? row.posts[0] || null : row.posts || null;
          const postStatus = String(postObj?.status || "published").toLowerCase();
          if (postStatus === "removed" || postStatus === "rejected" || postStatus === "blocked") {
            return false;
          }
          const vis = postObj?.visibility || "public";
          if (row.author_id === uid) return true;
          if (vis === "private") return false;
          if (vis === "followers" || vis === "friends") {
            return nextFollowing.has(row.author_id);
          }
          return true;
        })
        .map((row) => {
          const postObj = Array.isArray(row.posts) ? row.posts[0] || null : row.posts || null;
          const trackObj = Array.isArray(row.music_tracks)
            ? row.music_tracks[0] || null
            : row.music_tracks || null;

          const reactions = Array.isArray(postObj?.post_reactions) ? postObj.post_reactions : [];
          const comments = Array.isArray(postObj?.post_comments)
            ? postObj.post_comments.filter((c: any) => c.status !== "removed")
            : [];

          const postId = row.post_id || postObj?.id || null;
          const fallbackOwnName =
            uid && row.author_id === uid
              ? user?.user_metadata?.display_name ||
                user?.user_metadata?.full_name ||
                authData?.user?.user_metadata?.display_name ||
                authData?.user?.user_metadata?.full_name ||
                user?.email?.split("@")[0] ||
                authData?.user?.email?.split("@")[0]
              : null;
          const author: AuthorInfo = profilesMap[row.author_id] || {
            id: row.author_id,
            user_id: row.author_id,
            full_name: fallbackOwnName || "Utilizador",
          };
          const viewsCount = Number(row.view_count || 0);

          return {
            ...row,
            post_id: postId,
            post_status: postObj?.status || 'published',
            user_id: row.author_id,
            duration: formatDurationMs(row.duration_ms),
            caption: postObj?.body || "",
            posts: postObj ? { body: postObj.body } : null,
            music_tracks: trackObj,
            author,
            view_count: viewsCount,
            views_count: viewsCount,
            likes_count: reactions.length,
            comments_count: comments.length,
            shares_count: postId ? Number(shareCountsMap[postId] || 0) : 0,
            is_liked: uid ? reactions.some((r: any) => r.user_id === uid) : false,
            is_saved: postId ? savedPostIds.has(postId) : false,
          };
        });

      setVideos(hydratedVideos);
      setActiveVideo((prev) =>
        prev ? hydratedVideos.find((v) => v.id === prev.id) || prev : null
      );
      setError("");
    } catch (err) {
      console.error(err);
      setError("Não foi possível carregar os vídeos.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadMusic() {
    const { data, error: musicErr } = await supabase
      .from("music_tracks")
      .select("id,title,artist,audio_url,duration_ms")
      .eq("status", "published")
      .eq("rights_confirmed", true)
      .order("title");

    if (musicErr) {
      console.error("Erro ao carregar músicas:", musicErr);
      return;
    }

    setMusic((data || []) as MusicTrack[]);
  }

  useEffect(() => {
    void loadVideos();
    void loadMusic();
    return () => {
      globalPlayback.stopAll();
    };
  }, []);

  async function publishVideo(payload: PublishVideoPayload) {
    const {
      file,
      description,
      musicTrackId,
      musicVolume,
      originalVolume,
      audience,
    } = payload;

    if (!file) {
      setError("Seleciona um vídeo primeiro.");
      return;
    }

    if (!file.type.startsWith("video/")) {
      setError("O ficheiro selecionado não é um vídeo.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setError("O vídeo não pode ultrapassar 100 MB.");
      return;
    }

    setUploading(true);
    setPublishDone(false);
    setUploadProgress(5);
    setError("");

    let createdPostId: string | null = null;

    try {
      const {
        data: { user: authUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !authUser) {
        onOpenAuth?.();
        throw new Error("Inicia sessão para publicar.");
      }

      const [meta, uploaded] = await Promise.all([
        probeLocalVideoMetadata(file),
        uploadMedia(file, (pct) => setUploadProgress(Math.min(88, Math.max(8, Math.round(pct * 0.88)))), {
          kind: "post",
          userId: authUser.id,
        }),
      ]);

      if (!uploaded.secure_url || !uploaded.public_id) {
        throw new Error("O armazenamento não devolveu um vídeo válido.");
      }

      setUploadProgress(92);

      const { data: post, error: postError } = await supabase
        .from("posts")
        .insert({
          author_id: authUser.id,
          body: description.trim(),
          visibility: audience || "public",
          status: "published",
          music_track_id: musicTrackId || null,
          music_start_ms: 0,
          music_volume: musicVolume,
        })
        .select("id, status")
        .single();

      if (postError) throw postError;

      createdPostId = post.id;
      if (post.status && post.status !== "published") {
        await supabase
          .from("posts")
          .update({
            status: "published",
            visibility: audience || "public",
            updated_at: new Date().toISOString(),
          })
          .eq("id", post.id);
      }

      setUploadProgress(96);

      const selectedMusic = music.find((track) => track.id === musicTrackId);
      const resolvedDurationSec = uploaded.duration ?? meta.durationSec;
      const resolvedWidth = uploaded.width ?? meta.width;
      const resolvedHeight = uploaded.height ?? meta.height;
      const storageProvider = uploaded.storageProvider || "r2";
      const storageKey = uploaded.storageKey || uploaded.public_id;
      const thumbnailUrl =
        storageProvider === "cloudinary" && uploaded.secure_url.includes("/upload/")
          ? uploaded.secure_url.replace("/upload/", "/upload/so_0,f_jpg/")
          : null;

      const { data: createdVideo, error: videoError } = await supabase
        .from("videos")
        .insert({
          post_id: post.id,
          author_id: authUser.id,
          video_url: uploaded.secure_url,
          thumbnail_url: thumbnailUrl,
          storage_provider: storageProvider,
          storage_key: storageKey,
          original_file_name: file.name,
          mime_type: file.type,
          file_size_bytes: file.size,
          duration_ms: resolvedDurationSec ? Math.round(resolvedDurationSec * 1000) : null,
          width: resolvedWidth,
          height: resolvedHeight,
          aspect_ratio:
            resolvedWidth && resolvedHeight ? `${resolvedWidth}:${resolvedHeight}` : "9:16",
          music_track_id: selectedMusic?.id || null,
          music_start_ms: 0,
          music_end_ms: selectedMusic?.duration_ms || null,
          music_volume: musicTrackId ? musicVolume : 0,
          original_audio_enabled: originalVolume > 0,
          original_audio_volume: originalVolume,
          status: "published",
        })
        .select("id, status")
        .single();

      if (videoError) throw videoError;

      if (createdVideo?.id) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          if (accessToken) {
            await fetch("/api/videos/finalize", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify({
                videoId: createdVideo.id,
                postId: post.id,
                visibility: audience || "public",
              }),
            }).catch(() => {});
          }
        } catch {}
      }

      setPublishDone(true);
      setUploadProgress(100);

      await new Promise((r) => setTimeout(r, 700));

      setShowComposer(false);
      setUploadProgress(0);
      setPublishDone(false);

      showToast("Vídeo publicado com sucesso!", "success");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("konecta-posts-updated"));
      }
      await loadVideos(true);
    } catch (err: any) {
      console.error("Erro ao publicar vídeo:", err);

      if (createdPostId) {
        await supabase.from("posts").delete().eq("id", createdPostId);
      }

      setError(err.message || "Não foi possível publicar.");
      showToast(err.message || "Não foi possível publicar.", "error");
      setPublishDone(false);
    } finally {
      setUploading(false);
    }
  }

  const handleOpenPublish = () => {
    if (!currentUserId) {
      onOpenAuth?.();
      return;
    }
    setShowComposer(true);
  };

  const handleOpenPlayer = (video: VideoItem) => {
    globalPlayback.stopAll();
    setFullscreenOrientation(isVerticalVideo(video) ? "vertical" : "horizontal");
    setActiveVideo(video);
  };

  const handleLike = async (video: VideoItem) => {
    if (!currentUserId) {
      onOpenAuth?.();
      return;
    }
    if (!video.post_id) return;
    const postSt = String(video.post_status || "published").toLowerCase();
    if (postSt === "removed" || postSt === "rejected" || postSt === "blocked") {
      showToast("Este vídeo não está disponível para curtidas.", "info");
      return;
    }

    const currentlyLiked = video.is_liked;
    const nextLiked = !currentlyLiked;
    const nextCount = Math.max(0, video.likes_count + (nextLiked ? 1 : -1));

    const updateList = (list: VideoItem[]) =>
      list.map((v) =>
        v.id === video.id ? { ...v, is_liked: nextLiked, likes_count: nextCount } : v
      );

    setVideos(updateList);
    setActiveVideo((prev) =>
      prev && prev.id === video.id
        ? { ...prev, is_liked: nextLiked, likes_count: nextCount }
        : prev
    );

    const res = await d1Client.posts.toggleLike(video.post_id, currentlyLiked);
    if (!res?.success) {
      // Revert on failure
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? { ...v, is_liked: currentlyLiked, likes_count: video.likes_count }
            : v
        )
      );
      showToast("Não foi possível atualizar a curtida.", "error");
    }
  };

  const handleSave = async (video: VideoItem) => {
    if (!currentUserId) {
      onOpenAuth?.();
      return;
    }
    if (!video.post_id) return;

    const currentlySaved = video.is_saved;
    const nextSaved = !currentlySaved;

    setVideos((prev) =>
      prev.map((v) => (v.id === video.id ? { ...v, is_saved: nextSaved } : v))
    );
    setActiveVideo((prev) =>
      prev && prev.id === video.id ? { ...prev, is_saved: nextSaved } : prev
    );

    const res = await d1Client.favorites.toggle("post", video.post_id, currentlySaved);
    if (res?.error) {
      setVideos((prev) =>
        prev.map((v) => (v.id === video.id ? { ...v, is_saved: currentlySaved } : v))
      );
      showToast("Não foi possível guardar o vídeo.", "error");
    } else {
      showToast(nextSaved ? "Vídeo guardado nos favoritos." : "Removido dos favoritos.", "info");
    }
  };

  const handleShare = (video: VideoItem) => {
    openShareSheet({
      targetId: video.post_id || video.id,
      targetType: "post",
      title: video.caption || `Vídeo de ${video.author.full_name}`,
      authorName: video.author.full_name,
    });
  };

  const handleFollow = async (targetUserId: string) => {
    if (!currentUserId) {
      onOpenAuth?.();
      return;
    }
    if (!targetUserId || targetUserId === currentUserId) return;

    const currentlyFollowing = followingIds.has(targetUserId);
    const nextFollowing = !currentlyFollowing;

    setFollowingIds((prev) => {
      const copy = new Set(prev);
      if (nextFollowing) copy.add(targetUserId);
      else copy.delete(targetUserId);
      return copy;
    });

    const res = await d1Client.profiles.toggleFollow(targetUserId, nextFollowing);
    if (!res?.success) {
      setFollowingIds((prev) => {
        const copy = new Set(prev);
        if (currentlyFollowing) copy.add(targetUserId);
        else copy.delete(targetUserId);
        return copy;
      });
      showToast("Não foi possível atualizar.", "error");
    } else {
      showToast(
        nextFollowing ? "Agora segues este criador." : "Deixaste de seguir este criador.",
        "info"
      );
    }
  };

  const ownVideos = useMemo(
    () => videos.filter((v) => v.user_id === currentUserId),
    [videos, currentUserId]
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo || savingEdit) return;
    setSavingEdit(true);
    try {
      const selectedMusic = music.find((m) => m.id === editMusicId) || null;
      const nowIso = new Date().toISOString();

      if (editingVideo.post_id) {
        const { error: postErr } = await supabase
          .from("posts")
          .update({
            body: editCaption.trim(),
            music_track_id: editMusicId || null,
            updated_at: nowIso,
          })
          .eq("id", editingVideo.post_id);
        if (postErr) throw postErr;
      }

      const { error: vidErr } = await supabase
        .from("videos")
        .update({
          music_track_id: editMusicId || null,
          music_end_ms: selectedMusic?.duration_ms || null,
          updated_at: nowIso,
        })
        .eq("id", editingVideo.id);
      if (vidErr) throw vidErr;

      setVideos((prev) =>
        prev.map((v) =>
          v.id === editingVideo.id
            ? {
                ...v,
                caption: editCaption.trim(),
                posts: { body: editCaption.trim() },
                music_track_id: editMusicId || null,
                music_tracks: selectedMusic,
              }
            : v
        )
      );
      showToast("Vídeo atualizado com sucesso!", "success");
      setEditingVideo(null);
    } catch (err: any) {
      console.error("Erro ao editar vídeo:", err);
      showToast(err?.message || "Não foi possível atualizar o vídeo.", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingVideo || deleting) return;
    setDeleting(true);
    try {
      const { error: vidErr } = await supabase
        .from("videos")
        .delete()
        .eq("id", deletingVideo.id);
      if (vidErr) throw vidErr;

      if (deletingVideo.post_id) {
        await supabase.from("posts").delete().eq("id", deletingVideo.post_id);
      }

      setVideos((prev) => prev.filter((v) => v.id !== deletingVideo.id));
      if (activeVideo?.id === deletingVideo.id) {
        setActiveVideo(null);
      }
      showToast("Vídeo eliminado com sucesso!", "success");
      setDeletingVideo(null);
    } catch (err: any) {
      console.error("Erro ao eliminar vídeo:", err);
      showToast(err?.message || "Não foi possível eliminar o vídeo.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = videos.filter((video) => {
      if (view === "meus" && video.user_id !== currentUserId) return false;
      if (activeTab === "Com música" && !video.music_track_id) return false;
      if (activeTab === "Seguindo" && !followingIds.has(video.user_id)) return false;

      if (!q) return true;
      const authorName = (video.author.full_name || "").toLowerCase();
      const authorUsername = (video.author.username || "").toLowerCase();
      const body = (video.caption || "").toLowerCase();
      const musicTitle = (video.music_tracks?.title || "").toLowerCase();
      return (
        authorName.includes(q) ||
        authorUsername.includes(q) ||
        body.includes(q) ||
        musicTitle.includes(q)
      );
    });

    if (activeTab === "Mais recentes") {
      return [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return list;
  }, [videos, view, activeTab, search, currentUserId, followingIds]);

  if (showComposer) {
    return (
      <>
        <PublishVideoScreen
          musicTracks={music}
          publishing={uploading}
          onBack={() => {
            if (!uploading) setShowComposer(false);
          }}
          onPublish={publishVideo}
        />
        <ModernPublishProgressModal
          isOpen={uploading}
          progress={uploadProgress > 0 ? uploadProgress : undefined}
          isDone={publishDone}
          title="A publicar vídeo..."
          subtitle="A enviar e publicar o teu vídeo para a comunidade KONECTA."
        />
      </>
    );
  }

  return (
    <div className="videos-page min-h-screen bg-[#F4F6FA] text-[#172033] pb-20">
      <main className="max-w-6xl mx-auto">
        {/* TÍTULO E PUBLICAÇÃO */}
        <section className="px-4 pt-6 pb-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-[26px] font-extrabold tracking-tight text-[#172033]">
                Vídeos
              </h1>
              <p className="text-sm text-[#65676B] mt-1">
                Descobre vídeos e pessoas.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadVideos(true)}
                disabled={refreshing}
                aria-label="Atualizar vídeos"
                className="w-11 h-11 rounded-xl bg-white border border-[#E4E6EB] text-[#172033] hover:bg-[#E7F3FF] hover:text-[#1877ED] flex items-center justify-center transition-colors cursor-pointer"
              >
                <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
              </button>

              <button
                type="button"
                onClick={handleOpenPublish}
                className="flex items-center gap-2 bg-[#1877ED] hover:bg-[#0866D1] text-white px-4 py-3 rounded-xl font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                <Plus size={19} />
                <span>Publicar</span>
              </button>
            </div>
          </div>
        </section>

        {/* EXPLORAR / MEUS VÍDEOS */}
        <div className="px-4 mt-3 flex gap-7 border-b border-[#E4E6EB]">
          <button
            type="button"
            onClick={() => setView("explorar")}
            className={`pb-3 text-sm font-bold border-b-[3px] transition-colors cursor-pointer ${
              view === "explorar"
                ? "text-[#1877ED] border-[#1877ED]"
                : "text-[#65676B] border-transparent hover:text-[#172033]"
            }`}
          >
            Explorar
          </button>

          <button
            type="button"
            onClick={() => setView("meus")}
            className={`pb-3 text-sm font-bold border-b-[3px] transition-colors cursor-pointer ${
              view === "meus"
                ? "text-[#1877ED] border-[#1877ED]"
                : "text-[#65676B] border-transparent hover:text-[#172033]"
            }`}
          >
            Meus vídeos
          </button>
        </div>

        {view === "meus" ? (
          <MyVideosDashboard
            videos={videos}
            supabase={supabase}
            currentUser={user || (currentUserId ? { id: currentUserId } : null)}
            onPublish={handleOpenPublish}
            onOpenVideo={(vid) => handleOpenPlayer(vid)}
            onEdit={(vid) => {
              setEditingVideo(vid);
              setEditCaption(vid.caption || "");
              setEditMusicId(vid.music_track_id || "");
            }}
            onDelete={(vid) => setDeletingVideo(vid)}
          />
        ) : (
          <>
            {/* PESQUISA */}
            <div className="px-4 mt-4">
              <div className="h-12 rounded-xl bg-white border border-[#E4E6EB] flex items-center px-4 gap-3 focus-within:border-[#1877ED]">
                <Search size={19} className="text-[#65676B] shrink-0" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Pesquisar vídeos..."
                  aria-label="Pesquisar vídeos"
                  className="flex-1 outline-none bg-transparent text-sm text-[#172033]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Limpar pesquisa"
                    className="p-1 text-[#65676B] hover:text-[#172033] cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
            </div>

            {/* FILTROS */}
            <div className="px-4 mt-4 flex gap-2 overflow-x-auto no-scrollbar">
              {FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setActiveTab(item)}
                  className={`px-4 py-2.5 rounded-full whitespace-nowrap text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === item
                      ? "bg-[#1877ED] text-white"
                      : "bg-white text-[#65676B] border border-[#E4E6EB] hover:text-[#172033]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            {error && (
              <div className="px-4 mt-4">
                <div className="px-4 py-3 rounded-xl bg-[#FFF1F3] border border-[#E41E3F]/25 text-[#E41E3F] text-sm font-semibold">
                  {error}
                </div>
              </div>
            )}

            {/* GRELHA DE VÍDEOS */}
            <section className="px-3 sm:px-4 mt-5">
              {loading ? (
                <div className="bg-white rounded-2xl border border-[#E4E6EB] p-12 text-center flex flex-col items-center justify-center gap-3">
                  <Loader2 size={28} className="animate-spin text-[#1877ED]" />
                  <p className="text-sm text-[#65676B] font-medium">A carregar vídeos...</p>
                </div>
              ) : filteredVideos.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E4E6EB] p-12 text-center">
                  <Video size={42} className="mx-auto text-[#65676B]/40" />
                  <p className="font-bold mt-4 text-[#172033]">Nenhum vídeo encontrado</p>
                  <p className="text-sm text-[#65676B] mt-1">
                    {activeTab === "Seguindo"
                      ? "Os vídeos das pessoas que segues aparecerão aqui."
                      : "Os vídeos aparecerão aqui."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {filteredVideos.map((video) => {
                const author = video.author;
                const own = video.user_id === currentUserId;
                const isFollowingAuthor = followingIds.has(video.user_id);
                const resolvedVideoUrl =
                  resolvePublicMediaUrl(video.video_url) || video.video_url;
                const resolvedThumb =
                  resolvePublicMediaUrl(video.thumbnail_url) || null;
                const authorInitial = (author.full_name || "K").charAt(0).toUpperCase();

                return (
                  <article
                    key={video.id}
                    className="relative bg-white rounded-2xl overflow-visible border border-[#E4E6EB] shadow-sm flex flex-col"
                  >
                    {/* MINIATURA */}
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(video)}
                      aria-label={`Reproduzir vídeo de ${author.full_name}`}
                      className="relative w-full aspect-[4/3] bg-[#0B1F44] block overflow-hidden rounded-t-2xl group cursor-pointer"
                    >
                      {resolvedThumb ? (
                        <img
                          src={resolvedThumb}
                          alt={video.caption || `Vídeo de ${author.full_name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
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

                      <span className="absolute top-3 right-3 bg-black/50 text-white p-2 rounded-full backdrop-blur-xs">
                        <Play size={15} fill="white" />
                      </span>

                      {video.duration && (
                        <span className="absolute bottom-3 left-3 bg-black/60 text-white text-[11px] font-semibold px-2 py-1 rounded-md tabular-nums">
                          {video.duration}
                        </span>
                      )}
                    </button>

                    {/* AUTOR & CONTEÚDO */}
                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectUser?.(video.author_id)}
                            className="shrink-0 cursor-pointer"
                            aria-label={`Ver perfil de ${author.full_name}`}
                          >
                            {author.avatar_url ? (
                              <img
                                src={author.avatar_url}
                                alt={author.full_name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-[#E4E6EB]"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#1877ED] text-white text-xs font-bold flex items-center justify-center">
                                {authorInitial}
                              </div>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectUser?.(video.author_id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <p className="text-xs font-bold truncate text-[#172033]">
                                {author.full_name}
                              </p>
                              <UserBadge profile={author} size="xs" />
                            </div>
                            <p className="text-[10px] text-[#65676B] truncate">
                              {author.username
                                ? `@${author.username}`
                                : new Date(video.created_at).toLocaleDateString("pt-PT")}
                            </p>
                          </button>

                          {!own ? (
                            <button
                              type="button"
                              onClick={() => void handleFollow(video.user_id)}
                              className={`text-[11px] font-bold shrink-0 cursor-pointer ${
                                isFollowingAuthor
                                  ? "text-[#65676B]"
                                  : "text-[#1877ED] hover:text-[#0866D1]"
                              }`}
                            >
                              {isFollowingAuthor ? "A seguir" : "Seguir"}
                            </button>
                          ) : null}

                          <ContentMenu
                            targetType="video"
                            targetId={video.id}
                            isOwner={own}
                            isAdmin={isAdminUser}
                            postData={{
                              title: video.caption || `Vídeo de ${author.full_name}`,
                              body: video.caption,
                              video_url: resolvedVideoUrl,
                              thumbnail_url: resolvedThumb,
                              image_url: resolvedThumb,
                            }}
                            onEdit={
                              own
                                ? () => {
                                    setEditingVideo(video);
                                    setEditCaption(video.caption || "");
                                    setEditMusicId(video.music_track_id || "");
                                  }
                                : undefined
                            }
                            onDelete={own || isAdminUser ? () => setDeletingVideo(video) : undefined}
                            onShare={() => handleShare(video)}
                          />
                        </div>

                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          <PinnedFooterIndicator targetType="video" targetId={video.id} />
                          {own && (
                            <PromotePostButton
                              supabase={supabase}
                              postId={video.post_id || undefined}
                              targetType="video"
                              targetId={video.id}
                              variant="compact"
                              buttonLabel="Promover"
                              modalTitle="Promover vídeo"
                              benefitText="O teu vídeo ganha prioridade na página de Destaques e no rodapé da plataforma KONECTA."
                              ensurePostId={() =>
                                ensurePromotionBackingPost(supabase, {
                                  targetType: "video",
                                  targetId: video.id,
                                  existingPostId: video.post_id,
                                  title: video.caption || `Vídeo de ${author.full_name}`,
                                  summary: video.caption || "",
                                  imageUrl: resolvedThumb || resolvedVideoUrl,
                                })
                              }
                            />
                          )}
                        </div>

                        <p className="text-xs mt-2.5 line-clamp-2 text-[#172033]">
                          {video.caption ? <LinkifiedText text={video.caption} /> : "Vídeo"}
                        </p>

                        {video.music_track_id && (
                          <div className="flex items-center gap-1.5 mt-2.5 text-[#1877ED] min-w-0">
                            <Music2 size={14} className="shrink-0" />
                            <span className="text-[10px] font-medium truncate">
                              {video.music_tracks?.title || "Música"}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* INTERAÇÕES */}
                      <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#E4E6EB]">
                        <button
                          type="button"
                          onClick={() => void handleLike(video)}
                          aria-label="Curtir vídeo"
                          className="flex items-center gap-1 cursor-pointer group"
                        >
                          <Heart
                            size={18}
                            className={
                              video.is_liked
                                ? "text-[#E41E3F] fill-[#E41E3F]"
                                : "text-[#65676B] group-hover:text-[#E41E3F]"
                            }
                          />
                          {video.likes_count > 0 && (
                            <span className="text-[11px] font-semibold text-[#65676B] tabular-nums">
                              {video.likes_count}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setCommentsTarget(video)}
                          aria-label="Comentários do vídeo"
                          className="flex items-center gap-1 cursor-pointer group"
                        >
                          <MessageCircle
                            size={18}
                            className="text-[#65676B] group-hover:text-[#1877ED]"
                          />
                          {video.comments_count > 0 && (
                            <span className="text-[11px] font-semibold text-[#65676B] tabular-nums">
                              {video.comments_count}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShare(video)}
                          aria-label="Partilhar vídeo"
                          className="cursor-pointer group"
                        >
                          <Share2
                            size={18}
                            className="text-[#65676B] group-hover:text-[#1877ED]"
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSave(video)}
                          aria-label="Guardar vídeo"
                          className="cursor-pointer group"
                        >
                          <Bookmark
                            size={18}
                            className={
                              video.is_saved
                                ? "text-[#1877ED] fill-[#1877ED]"
                                : "text-[#65676B] group-hover:text-[#1877ED]"
                            }
                          />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
                </div>
              )}
            </section>
          </>
        )}
      </main>



      {/* LEITOR DE VÍDEO EM TELA CHEIA (VERTICAL / HORIZONTAL) */}
      {activeVideo && (() => {
        const currentIndex = filteredVideos.findIndex((v) => v.id === activeVideo.id);
        const hasPrev = currentIndex > 0;
        const hasNext = currentIndex >= 0 && currentIndex < filteredVideos.length - 1;
        return (
          <FullScreenVideoPlayer
            video={activeVideo}
            currentUser={user || (currentUserId ? { id: currentUserId } : null)}
            isFollowing={followingIds.has(activeVideo.user_id)}
            orientation={fullscreenOrientation}
            onChangeOrientation={setFullscreenOrientation}
            onClose={() => setActiveVideo(null)}
            onFollow={(uid) => void handleFollow(uid)}
            onLike={() => void handleLike(activeVideo)}
            onComment={() => setCommentsTarget(activeVideo)}
            onShare={() => handleShare(activeVideo)}
            onSave={() => void handleSave(activeVideo)}
            onSelectAuthor={(uid) => {
              setActiveVideo(null);
              onSelectUser?.(uid);
            }}
            onPrevious={
              hasPrev ? () => handleOpenPlayer(filteredVideos[currentIndex - 1]) : undefined
            }
            onNext={
              hasNext ? () => handleOpenPlayer(filteredVideos[currentIndex + 1]) : undefined
            }
          />
        );
      })()}

      {/* ECRÃ DE COMENTÁRIOS */}
      {commentsTarget && (
        <VideoCommentsModal
          supabase={supabase}
          video={commentsTarget}
          currentUser={user}
          currentUserId={currentUserId}
          onOpenAuth={onOpenAuth}
          onClose={() => setCommentsTarget(null)}
          onCommentCountDelta={(delta) => {
            setVideos((prev) =>
              prev.map((v) =>
                v.id === commentsTarget.id
                  ? { ...v, comments_count: Math.max(0, v.comments_count + delta) }
                  : v
              )
            );
            setActiveVideo((prev) =>
              prev && prev.id === commentsTarget.id
                ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) }
                : prev
            );
          }}
          onSelectUser={(uid) => {
            setCommentsTarget(null);
            setActiveVideo(null);
            onSelectUser?.(uid);
          }}
        />
      )}

      {/* MODAL EDITAR VÍDEO */}
      {editingVideo && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!savingEdit) setEditingVideo(null);
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl border border-[#E4E6EB] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-3">
              <h3 className="text-base font-extrabold text-[#172033]">Editar vídeo</h3>
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                disabled={savingEdit}
                className="w-8 h-8 rounded-full bg-[#F4F6FA] flex items-center justify-center text-[#172033] cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#172033] mb-1.5">
                Legenda
              </label>
              <textarea
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                rows={3}
                className="w-full bg-[#F4F6FA] border border-[#E4E6EB] rounded-xl p-3 text-sm text-[#172033] outline-none focus:border-[#1877ED] resize-none"
                placeholder="Descrição do vídeo..."
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#172033] mb-1.5">
                Música de fundo
              </label>
              <select
                value={editMusicId}
                onChange={(e) => setEditMusicId(e.target.value)}
                className="w-full bg-[#F4F6FA] border border-[#E4E6EB] rounded-xl p-3 text-sm text-[#172033] outline-none focus:border-[#1877ED]"
              >
                <option value="">Sem música de fundo</option>
                {music.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.title}
                    {track.artist ? ` — ${track.artist}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E6EB]">
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl bg-[#F4F6FA] text-xs font-bold text-[#172033] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-[#1877ED] hover:bg-[#0866D1] text-white text-xs font-bold cursor-pointer"
              >
                {savingEdit ? "A guardar..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CONFIRMAR ELIMINAÇÃO */}
      {deletingVideo && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!deleting) setDeletingVideo(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6EB] shadow-2xl p-5 space-y-4"
          >
            <h3 className="text-base font-extrabold text-[#172033]">Eliminar vídeo?</h3>
            <p className="text-sm text-[#65676B]">
              Esta ação remove permanentemente o vídeo e as respetivas estatísticas.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingVideo(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-[#F4F6FA] text-xs font-bold text-[#172033] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-[#E41E3F] text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? "A eliminar..." : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDICADOR CIRCULAR GIRATÓRIO PADRÃO DA PLATAFORMA */}
      <ModernPublishProgressModal
        isOpen={uploading || savingEdit}
        progress={uploading && uploadProgress > 0 ? uploadProgress : undefined}
        isDone={publishDone}
        title={savingEdit ? "A guardar alterações..." : "A publicar vídeo..."}
        subtitle={
          savingEdit
            ? "A atualizar os detalhes do teu vídeo."
            : "A enviar e publicar o teu vídeo para a comunidade KONECTA."
        }
      />
    </div>
  );
}



function VideoCommentsModal({
  supabase,
  video,
  currentUser,
  currentUserId,
  onOpenAuth,
  onClose,
  onCommentCountDelta,
  onSelectUser,
}: {
  supabase: SupabaseClient;
  video: VideoItem;
  currentUser?: any;
  currentUserId: string | null;
  onOpenAuth?: () => void;
  onClose: () => void;
  onCommentCountDelta: (delta: number) => void;
  onSelectUser: (userId: string) => void;
}) {
  const { showToast } = useUI();
  const [rawComments, setRawComments] = useState<any[]>([]);
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [likedCommentIds, setLikedCommentIds] = useState<Set<string>>(new Set());
  const [commentReactionCounts, setCommentReactionCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadCommentsData = async () => {
    if (!video.post_id) {
      setRawComments([]);
      setLikedCommentIds(new Set());
      setCommentReactionCounts({});
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await d1Client.posts.getComments(video.post_id);
      const comments = Array.isArray(res?.data?.data) ? res.data.data : [];
      setRawComments(comments);

      const commentIds = comments.map((comment: any) => comment.id).filter(Boolean);
      if (commentIds.length === 0) {
        setLikedCommentIds(new Set());
        setCommentReactionCounts({});
        return;
      }

      const { data: reactions, error: reactionsError } = await supabase
        .from('comment_reactions')
        .select('comment_id,user_id')
        .in('comment_id', commentIds)
        .eq('reaction', 'like');

      if (reactionsError) {
        console.warn('Não foi possível carregar as reações dos comentários:', reactionsError.message);
        setLikedCommentIds(new Set());
        setCommentReactionCounts({});
        return;
      }

      const counts: Record<string, number> = {};
      const liked = new Set<string>();
      (reactions || []).forEach((reaction: any) => {
        counts[reaction.comment_id] = (counts[reaction.comment_id] || 0) + 1;
        if (currentUserId && reaction.user_id === currentUserId) liked.add(reaction.comment_id);
      });
      setLikedCommentIds(liked);
      setCommentReactionCounts(counts);
    } catch (error) {
      console.error('Erro ao carregar comentários do vídeo:', error);
      setRawComments([]);
      setLikedCommentIds(new Set());
      setCommentReactionCounts({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    async function init() {
      setLoading(true);
      if (video.post_id) {
        await loadCommentsData();
      }
      if (mounted) setLoading(false);

      // Carregar utilizadores reais da comunidade para sugestões de menções @
      const { data: profs } = await supabase
        .from("profiles")
        .select("*")
        .limit(40);

      if (mounted && Array.isArray(profs)) {
        const mapped: MentionUser[] = profs
          .filter((p: any) => p.user_id)
          .map((p: any) => ({
            id: p.user_id,
            name: p.display_name || p.full_name || p.username || "Utilizador",
            username: p.username || null,
            avatar_url: p.avatar_url || null,
          }));
        setUsers(mapped);
      }
    }
    void init();
    return () => {
      mounted = false;
    };
  }, [video.post_id, supabase]);

  const mentionUsers = useMemo(() => {
    const map = new Map<string, MentionUser>();
    if (video.author?.user_id) {
      map.set(video.author.user_id, {
        id: video.author.user_id,
        name: video.author.display_name || video.author.full_name || "Autor",
        username: video.author.username || null,
        avatar_url: video.author.avatar_url || null,
      });
    }
    users.forEach((u) => {
      if (!map.has(u.id)) map.set(u.id, u);
    });
    rawComments.forEach((cm) => {
      const p = cm.profiles || {};
      const uid = cm.author_id || cm.user_id;
      if (uid && !map.has(uid)) {
        map.set(uid, {
          id: uid,
          name: p.display_name || p.full_name || p.username || "Utilizador",
          username: p.username || null,
          avatar_url: p.avatar_url || null,
        });
      }
    });
    return Array.from(map.values());
  }, [users, rawComments, video.author]);

  const threadedComments = useMemo<CommentThreadItem[]>(() => {
    const roots: CommentThreadItem[] = [];
    const byId = new Map<string, CommentThreadItem>();

    rawComments.forEach((cm) => {
      const p = cm.profiles || {};
      const item: CommentThreadItem = {
        id: cm.id,
        user_id: cm.author_id || cm.user_id,
        user_name: p.display_name || p.full_name || p.username || "Utilizador",
        avatar_url: p.avatar_url || null,
        text: cm.content || cm.body || "",
        created_at: cm.created_at,
        likes_count: commentReactionCounts[cm.id] || 0,
        is_liked: likedCommentIds.has(cm.id),
        replies: [],
      };
      byId.set(cm.id, item);
    });

    rawComments.forEach((cm) => {
      const node = byId.get(cm.id);
      if (!node) return;
      const parentId = cm.parent_comment_id;
      if (parentId && byId.has(parentId)) {
        const parent = byId.get(parentId)!;
        // Preserve the complete node (including its own replies) so threads can be nested.
        parent.replies = [...(parent.replies || []), node];
      } else {
        roots.push(node);
      }
    });

    return roots;
  }, [rawComments, likedCommentIds, commentReactionCounts]);

  const submitCommentOrReply = async (text: string, parentCommentId?: string) => {
    if (!currentUserId) {
      onOpenAuth?.();
      return false;
    }
    if (!video.post_id || !text.trim() || submitting) return false;
    const postSt = String(video.post_status || "published").toLowerCase();
    if (postSt === "removed" || postSt === "rejected" || postSt === "blocked") {
      showToast("Os comentários não estão disponíveis para este vídeo.", "info");
      return false;
    }

    setSubmitting(true);
    const res = await d1Client.posts.addComment(
      video.post_id,
      text.trim(),
      parentCommentId
    );
    setSubmitting(false);

    if (res?.error) {
      showToast(res.error.message || "Erro ao comentar.", "error");
      return false;
    }

    onCommentCountDelta(1);
    await loadCommentsData();
    return true;
  };

  const handleToggleLikeComment = async (commentId: string) => {
    if (!currentUserId) {
      onOpenAuth?.();
      return;
    }
    const { data: existing, error: lookupError } = await supabase
      .from('comment_reactions')
      .select('comment_id')
      .eq('comment_id', commentId)
      .eq('user_id', currentUserId)
      .maybeSingle();

    if (lookupError) {
      showToast('Não foi possível verificar a tua curtida. Tenta novamente.', 'error');
      return;
    }

    const result = existing
      ? await supabase.from('comment_reactions').delete().match({ comment_id: commentId, user_id: currentUserId })
      : await supabase.from('comment_reactions').insert({ comment_id: commentId, user_id: currentUserId, reaction: 'like' });

    if (result.error) {
      showToast(result.error.message || 'Não foi possível atualizar a curtida.', 'error');
      return;
    }
    await loadCommentsData();
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!currentUserId) return;
    const childCount = rawComments.filter(
      (c) => c.parent_comment_id === commentId
    ).length;

    const { error: delErr } = await supabase
      .from("post_comments")
      .delete()
      .eq("id", commentId)
      .eq("author_id", currentUserId);

    if (delErr) {
      showToast("Não foi possível eliminar este comentário.", "error");
      return;
    }

    onCommentCountDelta(-(1 + childCount));
    showToast("Comentário eliminado.", "success");
    await loadCommentsData();
  };

  const postStLower = String(video.post_status || "published").toLowerCase();
  const readOnly = postStLower === "removed" || postStLower === "rejected" || postStLower === "blocked";

  return (
    <div className="fixed inset-0 z-[220] bg-white overflow-y-auto" role="dialog" aria-modal="true" aria-label="Comentários do vídeo">
      <CommentsScreen
        readOnly={readOnly}
        post={{
          id: video.post_id || video.id,
          author_id: video.author?.user_id || video.user_id,
          user_name:
            video.author?.display_name ||
            video.author?.full_name ||
            video.author?.username ||
            "Utilizador",
          avatar_url: video.author?.avatar_url || null,
          description: video.caption || video.posts?.body || "Vídeo da comunidade KONECTA",
        }}
        currentUser={
          currentUser || (currentUserId ? { id: currentUserId } : null)
        }
        comments={threadedComments}
        users={mentionUsers}
        loading={loading}
        submitting={submitting}
        onBack={onClose}
        onComment={(text: any) => submitCommentOrReply(text)}
        onReply={(parentId: any, text: any) => submitCommentOrReply(text, parentId)}
        onLikeComment={handleToggleLikeComment}
        onDeleteComment={handleDeleteComment}
        onSelectUser={onSelectUser}
      />
    </div>
  );
}
