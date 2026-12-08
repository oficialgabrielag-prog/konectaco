import React, { useState, useRef, useEffect } from 'react';
import { X, ImagePlus, Music, Camera, Scissors, Trash2 } from 'lucide-react';
import { useToast } from '../context/UIContext';
import { d1Client } from '../lib/d1Client';
import { uploadToCloudinary, cldImage } from '../lib/cloudinary';
import { MusicTrack } from '../types';
import { MusicTrackPickerModal, MusicSnippetSelection } from './MusicTrackPickerModal';
import { ModernPublishProgressModal } from './ModernPublishProgressModal';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  onStoryCreated?: () => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  user,
  onStoryCreated,
}) => {
  const { showToast } = useToast();
  const [caption, setCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [attachedMusic, setAttachedMusic] = useState<MusicTrack | null>(null);
  const [musicSnippet, setMusicSnippet] = useState<MusicSnippetSelection>({ startMs: 0, endMs: null });
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishDone, setPublishDone] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setCaption('');
      setPhotoFile(null);
      setPhotoPreview(null);
      setAttachedMusic(null);
      setMusicSnippet({ startMs: 0, endMs: null });
      setUploadProgress(0);
      setPublishDone(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const formatTime = (ms?: number | null) => {
    if (ms == null) return '';
    const total = Math.floor(Math.max(0, ms) / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('A imagem excede o tamanho máximo de 10MB.', 'error');
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!caption.trim() && !photoFile && !attachedMusic) {
      showToast('Adiciona uma fotografia, texto ou música para publicar o story.', 'info');
      return;
    }
    if (publishing) return;

    setPublishing(true);
    try {
      let photoUrl: string | null = null;
      if (photoFile) {
        photoUrl = await uploadToCloudinary(photoFile, (p: number) => setUploadProgress(p), {
          kind: 'post',
          userId: user.id,
        });
      }

      const res = await d1Client.stories.create({
        caption: caption.trim() || undefined,
        photo_url: photoUrl,
        music_track: attachedMusic || undefined,
        music_track_id: attachedMusic?.id || null,
        music_start_ms: musicSnippet.startMs ?? 0,
        music_end_ms: musicSnippet.endMs ?? null,
        music_volume: 1,
        visibility: 'public',
      });

      if (res.error || !res.data) {
        throw new Error(res.error?.message || 'Não foi possível publicar o story.');
      }

      setPublishDone(true);
      await new Promise((r) => setTimeout(r, 750));
      showToast('Story publicado com sucesso! Visível por 24 horas.', 'success');
      onStoryCreated?.();
      onClose();
    } catch (err: any) {
      console.error('Erro ao publicar story:', err);
      showToast(err?.message || 'Erro ao publicar story.', 'error');
    } finally {
      setPublishing(false);
      setPublishDone(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#E4E6EB] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E4E6EB] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
              <Camera size={17} />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1C1E21]">Publicar Story</h2>
              <p className="text-[11px] text-[#65676B]">Fica disponível durante 24 horas</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#65676B] flex items-center justify-center transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handlePublishStory} className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Live Story Preview Canvas */}
          <div className="relative w-full aspect-[9/12] max-h-[320px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#1877F2] via-[#123B83] to-[#0B1F44] border border-[#E4E6EB] flex flex-col items-center justify-center p-5 text-center">
            {photoPreview && (
              <>
                <img
                  src={photoPreview}
                  alt="Pré-visualização do story"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/30" />
              </>
            )}

            {photoPreview && (
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(photoPreview);
                  setPhotoFile(null);
                  setPhotoPreview(null);
                }}
                aria-label="Remover fotografia"
                className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
              >
                <Trash2 size={15} />
              </button>
            )}

            <div className="relative z-10 w-full">
              {caption ? (
                <p className="text-white font-bold text-base sm:text-lg leading-snug drop-shadow line-clamp-5 whitespace-pre-wrap">
                  {caption}
                </p>
              ) : !photoPreview ? (
                <p className="text-white/75 text-xs font-medium">
                  Adiciona uma fotografia, legenda ou música ao teu story
                </p>
              ) : null}
            </div>

            {attachedMusic && (
              <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center gap-2.5 bg-black/65 backdrop-blur-sm text-white px-3 py-2 rounded-xl border border-white/15">
                <div className="w-8 h-8 rounded-lg overflow-hidden bg-white/10 shrink-0">
                  {attachedMusic.cover_url ? (
                    <img
                      src={cldImage(attachedMusic.cover_url, { w: 64, h: 64 }) || attachedMusic.cover_url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white">
                      <Music size={14} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs font-bold truncate">{attachedMusic.title}</p>
                  <p className="text-[10px] text-white/75 truncate">
                    {attachedMusic.artist}
                    {musicSnippet.endMs != null
                      ? ` · ${formatTime(musicSnippet.startMs)}–${formatTime(musicSnippet.endMs)}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAttachedMusic(null);
                    setMusicSnippet({ startMs: 0, endMs: null });
                  }}
                  aria-label="Remover música"
                  className="w-6 h-6 rounded-full bg-white/15 hover:bg-red-500 text-white flex items-center justify-center shrink-0"
                >
                  <X size={12} />
                </button>
              </div>
            )}
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Escreve uma legenda ou mensagem para o teu story..."
            rows={2}
            maxLength={280}
            className="w-full rounded-xl bg-[#F0F2F5] focus:bg-white border border-[#E4E6EB] focus:border-[#1877F2] px-3.5 py-2.5 text-sm text-[#1C1E21] outline-none resize-none transition-colors"
          />

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E6EB] flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 min-h-[40px] px-3 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-xs font-semibold text-[#1C1E21] transition-colors"
              >
                <ImagePlus size={18} className="text-emerald-600" />
                <span>{photoFile ? 'Trocar Foto' : 'Foto'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoSelect}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setShowMusicModal(true)}
                className="flex items-center gap-2 min-h-[40px] px-3 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-xs font-semibold text-[#1C1E21] transition-colors"
              >
                {attachedMusic ? <Scissors size={16} className="text-[#8B5CF6]" /> : <Music size={18} className="text-[#8B5CF6]" />}
                <span>{attachedMusic ? 'Editar Música' : 'Música'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={publishing || (!caption.trim() && !photoFile && !attachedMusic)}
              className="bg-[#1877F2] hover:bg-[#0866D1] text-white min-h-[40px] px-5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {publishing ? 'A publicar...' : 'Publicar Story'}
            </button>
          </div>
        </form>
      </div>

      <MusicTrackPickerModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        onSelectTrack={(track, snippet) => {
          const startMs = snippet?.startMs ?? 0;
          const endMs = snippet?.endMs ?? null;
          setAttachedMusic({
            ...track,
            music_start_ms: startMs,
            music_end_ms: endMs,
          } as any);
          setMusicSnippet({ startMs, endMs });
        }}
        selectedTrackId={attachedMusic?.id}
      />

      <ModernPublishProgressModal
        isOpen={publishing}
        progress={uploadProgress > 0 ? uploadProgress : undefined}
        isDone={publishDone}
        title="A publicar story..."
        subtitle="A preparar o teu story para os teus contactos."
      />
    </div>
  );
};
