import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Video,
  Music,
  Volume2,
  VolumeX,
  Scissors,
  Globe,
  Users,
  Lock,
  Upload,
  CheckCircle2,
  Loader2,
  Trash2
} from 'lucide-react';
import { MusicTrack } from '../types';
import { d1Client } from '../lib/d1Client';
import { uploadMedia, UPLOAD_LIMITS } from '../lib/cloudinary';
import { MusicTrackPickerModal, MusicSnippetSelection } from './MusicTrackPickerModal';
import { ModernPublishProgressModal } from './ModernPublishProgressModal';
import { useToast, useHideBottomNav } from '../context/UIContext';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { DetectedLinkCards } from './LinkifiedText';

interface CreateReelModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  onReelCreated?: (reel: any) => void;
}

const ACCEPTED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|3gp|3g2)$/i;

export const CreateReelModal: React.FC<CreateReelModalProps> = ({
  isOpen,
  onClose,
  user,
  onReelCreated,
}) => {
  const { showToast } = useToast();
  useHideBottomNav('create-reel-modal', isOpen);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{ width?: number; height?: number }>({});
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public');

  const [selectedTrack, setSelectedTrack] = useState<MusicTrack | null>(null);
  const [musicSnippet, setMusicSnippet] = useState<MusicSnippetSelection>({ startMs: 0, endMs: null });
  const [musicVolume, setMusicVolume] = useState<number>(0.85);
  const [originalVolume, setOriginalVolume] = useState<number>(0.35);
  const [showMusicPicker, setShowMusicPicker] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [publishDone, setPublishDone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      globalPlayback.stopAll();
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current.src = '';
      }
      if (videoRef.current) {
        videoRef.current.pause();
      }
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
      setVideoFile(null);
      setVideoPreviewUrl(null);
      setVideoDurationSec(null);
      setVideoDimensions({});
      setCaption('');
      setVisibility('public');
      setSelectedTrack(null);
      setMusicSnippet({ startMs: 0, endMs: null });
      setMusicVolume(0.85);
      setOriginalVolume(0.35);
      setUploading(false);
      setPublishDone(false);
      setProgress(0);
      setPreviewPlaying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  // Synchronize preview audio volume with sliders
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = selectedTrack ? originalVolume : 1;
      videoRef.current.muted = Boolean(selectedTrack && originalVolume <= 0.02);
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = musicVolume;
    }
  }, [musicVolume, originalVolume, selectedTrack]);

  if (!isOpen) return null;

  const startSec = Math.max(0, (musicSnippet.startMs || 0) / 1000);
  const endSec =
    musicSnippet.endMs && musicSnippet.endMs > (musicSnippet.startMs || 0)
      ? musicSnippet.endMs / 1000
      : null;

  const handleFileSelected = (file?: File | null) => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/') || ACCEPTED_VIDEO_EXTENSIONS.test(file.name);
    if (!isVideo) {
      showToast('Seleciona um ficheiro de vídeo válido (MP4, WebM, MOV ou 3GP).', 'error');
      return;
    }
    if (file.size > UPLOAD_LIMITS.videoBytes) {
      const mb = Math.round(UPLOAD_LIMITS.videoBytes / (1024 * 1024));
      showToast(`O vídeo excede o limite máximo de ${mb} MB.`, 'error');
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    const objUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(objUrl);
    setVideoDurationSec(null);
    setPreviewPlaying(false);
  };

  const toggleSyncPreview = async () => {
    const vid = videoRef.current;
    const aud = musicAudioRef.current;
    if (!vid) return;

    if (!vid.paused) {
      vid.pause();
      if (aud && !aud.paused) aud.pause();
      setPreviewPlaying(false);
      return;
    }

    globalPlayback.stopAll();
    vid.volume = selectedTrack ? originalVolume : 1;
    vid.muted = Boolean(selectedTrack && originalVolume <= 0.02);

    try {
      await vid.play();
      setPreviewPlaying(true);
      if (selectedTrack?.audio_url && aud) {
        if (aud.src !== selectedTrack.audio_url) {
          aud.src = selectedTrack.audio_url;
        }
        aud.volume = musicVolume;
        try {
          aud.currentTime = startSec;
        } catch {}
        await aud.play().catch(() => {});
      }
    } catch {
      setPreviewPlaying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Inicia sessão para publicar um Reel.', 'error');
      return;
    }
    if (!videoFile) {
      showToast('Seleciona primeiro um vídeo da galeria.', 'error');
      return;
    }
    if (videoDurationSec && videoDurationSec > UPLOAD_LIMITS.reelSeconds) {
      showToast(`O vídeo deve ter no máximo ${UPLOAD_LIMITS.reelSeconds} segundos.`, 'error');
      return;
    }
    if (uploading) return;

    setPublishDone(false);
    setUploading(true);
    setProgress(5);

    try {
      if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
      if (musicAudioRef.current && !musicAudioRef.current.paused) musicAudioRef.current.pause();
      setPreviewPlaying(false);

      const uploadRes = await uploadMedia(
        videoFile,
        (pct) => setProgress(Math.max(5, Math.min(85, Math.round(pct * 0.85)))),
        { kind: 'reel', userId: user.id }
      );

      setProgress(90);

      const resolvedDuration =
        typeof uploadRes.duration === 'number' && uploadRes.duration > 0
          ? Math.round(uploadRes.duration)
          : videoDurationSec
            ? Math.round(videoDurationSec)
            : undefined;

      const resolvedEndMs =
        selectedTrack
          ? musicSnippet.endMs && musicSnippet.endMs > (musicSnippet.startMs || 0)
            ? musicSnippet.endMs
            : (musicSnippet.startMs || 0) + (resolvedDuration ? resolvedDuration * 1000 : 30000)
          : undefined;

      const res = await d1Client.reels.create({
        cloudinary_public_id: uploadRes.public_id || uploadRes.storageKey || `reel_${Date.now()}`,
        video_url: uploadRes.secure_url,
        caption: caption.trim(),
        format: uploadRes.format || 'mp4',
        width: uploadRes.width || videoDimensions.width,
        height: uploadRes.height || videoDimensions.height,
        duration_seconds: resolvedDuration,
        bytes: uploadRes.bytes || videoFile.size,
        visibility,
        music: selectedTrack
          ? {
              track_id: selectedTrack.id,
              start_ms: Math.max(0, musicSnippet.startMs || 0),
              end_ms: resolvedEndMs || 30000,
              music_volume: musicVolume,
              original_audio_volume: originalVolume,
            }
          : undefined,
      });

      if (res?.error || res?.blocked) {
        const msg =
          typeof res.error === 'string'
            ? res.error
            : res.error?.message || 'Não foi possível publicar o Reel.';
        showToast(msg, 'error');
        return;
      }

      const createdReel = res?.data?.data || res?.data;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-reels-updated', { detail: { reel: createdReel } }));
      }

      setProgress(100);
      setPublishDone(true);
      await new Promise((r) => setTimeout(r, 850));

      showToast('Reel publicado com sucesso!', 'success');
      onReelCreated?.(createdReel);
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar e publicar o vídeo.', 'error');
    } finally {
      setUploading(false);
      setPublishDone(false);
      setProgress(0);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
        onClick={() => !uploading && onClose()}
      >
        <div
          className="bg-white w-full max-w-2xl rounded-2xl border border-[#E4E6EB] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#E4E6EB] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
                <Video size={19} />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1C1E21]">Publicar Reel com Música</h2>
                <p className="text-xs text-[#65676B]">
                  Vídeo até {UPLOAD_LIMITS.reelSeconds}s · MP4, WebM ou MOV · Máx. 100 MB
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              aria-label="Fechar"
              className="w-9 h-9 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#65676B] flex items-center justify-center disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/3gpp,video/*"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />

            {selectedTrack?.audio_url && (
              <audio
                ref={musicAudioRef}
                src={selectedTrack.audio_url}
                preload="auto"
                playsInline
                onTimeUpdate={(e) => {
                  const audio = e.currentTarget;
                  if (endSec !== null && audio.currentTime >= endSec - 0.08 && !audio.paused) {
                    audio.currentTime = startSec;
                  }
                }}
              />
            )}

            {/* Video Picker / Preview */}
            {!videoPreviewUrl ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-12 px-6 rounded-2xl border-2 border-dashed border-[#1877F2]/40 bg-[#F0F6FF] hover:bg-[#E7F3FF] transition-colors flex flex-col items-center justify-center gap-3 text-center"
              >
                <div className="w-14 h-14 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-sm">
                  <Upload size={24} />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1C1E21]">Selecionar vídeo da galeria</p>
                  <p className="text-xs text-[#65676B] mt-1">
                    Escolhe um vídeo vertical ou horizontal até {UPLOAD_LIMITS.reelSeconds} segundos
                  </p>
                </div>
              </button>
            ) : (
              <div className="bg-slate-950 rounded-2xl overflow-hidden relative border border-[#E4E6EB]">
                <video
                  ref={videoRef}
                  src={videoPreviewUrl}
                  playsInline
                  loop
                  onClick={toggleSyncPreview}
                  onLoadedMetadata={(e) => {
                    const vid = e.currentTarget;
                    if (Number.isFinite(vid.duration) && vid.duration > 0) {
                      setVideoDurationSec(vid.duration);
                      if (vid.duration > UPLOAD_LIMITS.reelSeconds) {
                        showToast(
                          `Este vídeo tem ${Math.round(vid.duration)}s. O máximo permitido para Reels é ${UPLOAD_LIMITS.reelSeconds}s.`,
                          'error'
                        );
                      }
                    }
                    if (vid.videoWidth && vid.videoHeight) {
                      setVideoDimensions({ width: vid.videoWidth, height: vid.videoHeight });
                    }
                  }}
                  onEnded={() => {
                    if (musicAudioRef.current) {
                      musicAudioRef.current.currentTime = startSec;
                    }
                  }}
                  className="w-full max-h-[340px] object-contain mx-auto cursor-pointer bg-black"
                />

                {/* Top Overlay Controls */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-bold backdrop-blur-xs">
                    {videoDurationSec ? `${Math.round(videoDurationSec)}s` : 'Vídeo'}
                  </span>
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={toggleSyncPreview}
                      className="px-3 py-1.5 rounded-full bg-[#1877F2] text-white text-xs font-bold shadow-sm hover:bg-[#0866D1]"
                    >
                      {previewPlaying ? 'Pausar prévia' : 'Pré-visualizar'}
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-full bg-black/70 text-white text-xs font-bold hover:bg-black"
                    >
                      Trocar vídeo
                    </button>
                  </div>
                </div>

                {/* Discrete Music Preview Pill on Video */}
                {selectedTrack && (
                  <div className="absolute bottom-3 left-3 pointer-events-none">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1877F2]/90 text-white text-xs font-semibold shadow-sm backdrop-blur-xs">
                      <span>♫</span>
                      <span className="truncate max-w-[220px]">
                        {selectedTrack.title}
                        {selectedTrack.artist ? ` · ${selectedTrack.artist}` : ''}
                      </span>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Caption */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1C1E21]">Legenda do Reel</label>
              <textarea
                rows={3}
                maxLength={500}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Descreve o teu vídeo, partilha contexto ou usa #hashtags..."
                className="w-full p-3 rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] focus:bg-white focus:border-[#1877F2] outline-none text-sm text-[#1C1E21] resize-none"
              />
              <DetectedLinkCards text={caption} composerPreview maxCards={2} />
            </div>

            {/* Music Selection & Mixing */}
            <div className="p-4 rounded-2xl border border-[#E4E6EB] bg-[#F7F8FA] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Music size={17} className="text-[#1877F2]" />
                  <span className="text-xs font-bold text-[#1C1E21]">Música de Fundo (Opcional)</span>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setShowMusicPicker(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#E7F3FF] hover:bg-[#D8EAFF] text-[#1877F2] text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  {selectedTrack ? <Scissors size={13} /> : <Music size={13} />}
                  <span>{selectedTrack ? 'Alterar / Cortar' : 'Escolher Música'}</span>
                </button>
              </div>

              {selectedTrack ? (
                <div className="space-y-3 bg-white p-3.5 rounded-xl border border-[#E4E6EB]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1877F2] truncate">
                        ♫ {selectedTrack.title}
                        {selectedTrack.artist ? ` · ${selectedTrack.artist}` : ''}
                      </p>
                      <p className="text-[11px] text-[#65676B]">
                        Trecho: {Math.floor(startSec)}s
                        {endSec ? ` → ${Math.floor(endSec)}s` : ' até ao fim do vídeo'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        if (musicAudioRef.current) musicAudioRef.current.pause();
                        setSelectedTrack(null);
                        setMusicSnippet({ startMs: 0, endMs: null });
                      }}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      title="Remover música"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {/* Volume Mix Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4E6EB]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#1C1E21]">
                        <span className="flex items-center gap-1">
                          <Music size={12} className="text-[#1877F2]" /> Volume da Música
                        </span>
                        <span className="text-[#1877F2] tabular-nums">{Math.round(musicVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={musicVolume}
                        onChange={(e) => setMusicVolume(Number(e.target.value))}
                        className="w-full accent-[#1877F2] cursor-pointer h-1.5 bg-[#E4E6EB] rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#1C1E21]">
                        <span className="flex items-center gap-1">
                          {originalVolume > 0.02 ? <Volume2 size={12} /> : <VolumeX size={12} />} Áudio Original
                        </span>
                        <span className="text-[#65676B] tabular-nums">{Math.round(originalVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={originalVolume}
                        onChange={(e) => setOriginalVolume(Number(e.target.value))}
                        className="w-full accent-[#1877F2] cursor-pointer h-1.5 bg-[#E4E6EB] rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#65676B]">
                  Podes publicar com o áudio original do vídeo ou adicionar uma música da biblioteca oficial da KONECTA.
                </p>
              )}
            </div>

            {/* Visibility */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#1C1E21] mr-1">Visibilidade:</span>
              {[
                { id: 'public', label: 'Público', Icon: Globe },
                { id: 'followers', label: 'Seguidores', Icon: Users },
                { id: 'private', label: 'Privado', Icon: Lock },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={uploading}
                  onClick={() => setVisibility(id as any)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    visibility === id
                      ? 'bg-[#1877F2] text-white border-[#1877F2]'
                      : 'bg-white text-[#65676B] border-[#E4E6EB] hover:bg-[#F0F2F5]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Submit Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E4E6EB]">
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] text-xs font-bold text-[#1C1E21] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={uploading || !videoFile}
                className="px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#0866D1] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
              >
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                <span>{uploading ? 'A publicar...' : 'Publicar Reel'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <MusicTrackPickerModal
        isOpen={showMusicPicker}
        onClose={() => setShowMusicPicker(false)}
        selectedTrackId={selectedTrack?.id || null}
        onSelectTrack={(track, snippet) => {
          setSelectedTrack(track);
          setMusicSnippet(snippet || { startMs: 0, endMs: null });
        }}
      />

      <ModernPublishProgressModal
        isOpen={uploading}
        progress={progress > 0 ? progress : undefined}
        isDone={publishDone}
        title="A publicar o teu reel..."
        subtitle="A preparar e publicar o teu vídeo curto para a comunidade."
      />
    </>
  );
};
