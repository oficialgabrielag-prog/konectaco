import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { d1Client } from '../lib/d1Client';
import { useToast } from '../context/UIContext';
import { uploadMediaToCloudinary } from '../lib/cloudinary';
import { Image, X, FileText, Music } from 'lucide-react';
import { GoogleDrivePickerModal, SelectedDocumentResult } from './GoogleDrivePickerModal';
import { ModernPublishProgressModal } from './ModernPublishProgressModal';
import { MusicTrackPickerModal } from './MusicTrackPickerModal';
import { MusicTrack } from '../types';
import { cldImage } from '../lib/cloudinary';
import { DetectedLinkCards } from './LinkifiedText';

interface PostCreationBoxProps {
  communityId?: string | null;
  onPostCreated: () => void;
  onClose?: () => void;
}

export const PostCreationBox: React.FC<PostCreationBoxProps> = ({ 
  communityId, 
  onPostCreated,
  onClose 
}) => {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [postSuccess, setPostSuccess] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [attachedDocName, setAttachedDocName] = useState<string | null>(null);
  const [isDocAttachment, setIsDocAttachment] = useState(false);
  const [attachedMusic, setAttachedMusic] = useState<MusicTrack | null>(null);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const { showToast } = useToast();

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const res = await uploadMediaToCloudinary(file, (p) => {
        setUploadProgress(p);
      }, { kind: 'post' });
      setMediaUrl(res.secure_url);
      showToast('Imagem carregada com sucesso.', 'success');
    } catch (err: any) {
      console.error('Erro ao carregar imagem para o post:', err);
      showToast(err?.message || 'Falha ao carregar imagem.', 'error');
    } finally {
      setUploadingImage(false);
      setUploadProgress(0);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !mediaUrl && !attachedMusic) return;

    setLoading(true);
    try {
      const res = await d1Client.posts.create({
        content: content.trim(),
        image_url: mediaUrl || undefined,
        music_track: attachedMusic || undefined,
        music_track_id: attachedMusic?.id || undefined,
        audio_url: attachedMusic?.audio_url || undefined,
        music_start_ms: (attachedMusic as any)?.music_start_ms ?? (attachedMusic as any)?.start_ms ?? 0,
        music_end_ms: (attachedMusic as any)?.music_end_ms ?? (attachedMusic as any)?.end_ms ?? null,
        music_volume: 1,
        community_id: communityId || undefined
      });

      if (res.error) {
        showToast(res.error.message || 'Erro ao publicar.', 'error');
        return;
      }

      setContent('');
      setMediaUrl(null);
      setAttachedMusic(null);

      const createdPost = res.data?.data || res.data;
      setPostSuccess(true);
      await new Promise((r) => setTimeout(r, 850));

      if (res.message || createdPost?.status === 'review') {
        showToast(res.message || 'Publicação enviada! Ficará visível para todos após aprovação do administrador.', 'info');
      } else {
        showToast('Publicação criada com sucesso!', 'success');
      }
      onPostCreated();
      if (onClose) onClose();
    } catch (err: any) {
      console.error('Erro ao criar publicação:', err);
      showToast(err.message || 'Erro ao criar publicação.', 'error');
    } finally {
      setLoading(false);
      setPostSuccess(false);
    }
  };

  return (
    <div className="bg-white p-5 sm:p-6 rounded-xl border border-[#E4E6EB] shadow-lg">
      <div className="flex items-center justify-between mb-3 pb-3 border-b border-[#E4E6EB]">
        <span className="text-base font-bold text-[#1C1E21]">
          {communityId ? 'Nova Publicação na Comunidade' : 'Criar Publicação'}
        </span>
        {onClose && (
          <button 
            type="button" 
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F0F2F5] text-[#65676B] hover:text-[#1C1E21] hover:bg-[#E4E6EB] transition-colors"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Em que estás a pensar?"
          className="w-full p-4 rounded-xl bg-[#F0F2F5] focus:bg-white border border-[#E4E6EB] focus:border-[#1877F2] text-sm sm:text-base text-[#1C1E21] focus:outline-none resize-none transition-colors"
          rows={4}
        />

        <DetectedLinkCards text={content} composerPreview maxCards={2} />

        {mediaUrl && (
          <div className="relative rounded-xl overflow-hidden bg-[#F0F2F5] p-2 border border-[#E4E6EB]">
            {isDocAttachment ? (
              <div className="flex items-center gap-3 p-3 bg-white rounded-xl">
                <div className="w-10 h-10 rounded-lg bg-[#E7F3FF] flex items-center justify-center text-[#1877F2] shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 truncate">
                  <p className="text-xs font-bold text-[#1C1E21] truncate">
                    {attachedDocName || 'Documento Google Drive'}
                  </p>
                  <span className="text-[10px] text-[#1877F2] font-semibold uppercase tracking-wider">
                    Google Drive Anexado
                  </span>
                </div>
              </div>
            ) : (
              <div className="max-h-56 overflow-hidden rounded-lg">
                <img src={mediaUrl} alt="" className="w-full h-full object-cover" />
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setMediaUrl(null);
                setAttachedDocName(null);
                setIsDocAttachment(false);
              }}
              className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center bg-black/60 text-white rounded-full hover:bg-black"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {attachedMusic && (
          <div className="flex items-center justify-between gap-3 p-3 bg-[#F0F4FC] rounded-xl border border-[#DCE4F2]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#CBD5E1] border border-[#CBD5E1] shrink-0">
                {attachedMusic.cover_url ? (
                  <img
                    src={cldImage(attachedMusic.cover_url, { w: 80, h: 80 }) || attachedMusic.cover_url}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#1877F2] bg-[#E7F3FF]">
                    <Music size={18} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 truncate">
                <p className="text-xs font-bold text-[#1C1E21] truncate">
                  {attachedMusic.title}
                </p>
                <p className="text-[11px] text-[#65676B] truncate">
                  {attachedMusic.artist} · Música Konecta
                  {(attachedMusic as any)?.music_end_ms != null &&
                    ` (${Math.floor((((attachedMusic as any).music_start_ms || 0) / 1000) / 60)}:${Math.floor((((attachedMusic as any).music_start_ms || 0) / 1000) % 60).toString().padStart(2, '0')}–${Math.floor((Number((attachedMusic as any).music_end_ms) / 1000) / 60)}:${Math.floor((Number((attachedMusic as any).music_end_ms) / 1000) % 60).toString().padStart(2, '0')})`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAttachedMusic(null)}
              className="w-7 h-7 flex items-center justify-center rounded-full bg-white hover:bg-red-50 text-[#65676B] hover:text-red-500 border border-[#E4E6EB] transition-colors shrink-0"
              aria-label="Remover música"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[#E4E6EB] flex-wrap gap-2">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <label className="flex items-center gap-2 min-h-[40px] px-3 rounded-lg hover:bg-[#F0F2F5] cursor-pointer text-xs sm:text-sm font-semibold text-[#65676B] hover:text-[#1C1E21] transition-colors">
              <Image size={20} className="text-emerald-600" />
              <span>{uploadingImage ? 'A carregar foto...' : 'Foto'}</span>
              <input 
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={(e) => {
                  setIsDocAttachment(false);
                  setAttachedDocName(null);
                  handleImageUpload(e);
                }}
                disabled={uploadingImage} 
              />
            </label>

            {/* Music Library Attachment Button */}
            <button
              type="button"
              onClick={() => setShowMusicModal(true)}
              className="flex items-center gap-2 min-h-[40px] px-3 rounded-lg hover:bg-[#F0F2F5] text-xs sm:text-sm font-semibold text-[#65676B] hover:text-[#8B5CF6] transition-colors"
              title="Adicionar música da biblioteca KONECTA"
            >
              <Music size={19} className="text-[#8B5CF6]" />
              <span>Música</span>
            </button>

            {/* Google Drive Document / File Button */}
            <button
              type="button"
              onClick={() => setShowDriveModal(true)}
              className="flex items-center gap-2 min-h-[40px] px-3 rounded-lg hover:bg-[#F0F2F5] text-xs sm:text-sm font-semibold text-[#65676B] hover:text-[#1877F2] transition-colors"
              title="Importar documento ou imagem do Google Drive"
            >
              <svg className="w-5 h-5" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/>
                <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44c-.8 1.4-1.2 2.95-1.2 4.5h27.5z" fill="#00ac47"/>
                <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/>
                <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/>
                <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/>
                <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/>
              </svg>
              <span>Google Drive</span>
            </button>
          </div>

          <button 
            type="submit" 
            disabled={loading || (!content.trim() && !mediaUrl && !attachedMusic)}
            className="bg-[#1877F2] hover:bg-[#0866D1] text-white min-h-[40px] px-6 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {loading ? 'A publicar...' : 'Publicar'}
          </button>
        </div>
      </form>

      {/* Google Drive Document Picker Modal */}
      <GoogleDrivePickerModal
        isOpen={showDriveModal}
        onClose={() => setShowDriveModal(false)}
        title="Selecionar Documento do Google Drive"
        onSelectDocument={(doc) => {
          setMediaUrl(doc.cloudinaryUrl || doc.driveUrl || null);
          setAttachedDocName(doc.name);
          setIsDocAttachment(!doc.mimeType?.startsWith('image/'));
          if (!content.trim() && !doc.mimeType?.startsWith('image/')) {
            setContent(`Partilha de documento: ${doc.name}`);
          }
        }}
      />

      {/* Music Track Picker Modal */}
      <MusicTrackPickerModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        onSelectTrack={(track, snippet) => {
          const startMs = snippet?.startMs ?? 0;
          const endMs = snippet?.endMs ?? null;
          setAttachedMusic({
            ...track,
            start_ms: startMs,
            end_ms: endMs,
            music_start_ms: startMs,
            music_end_ms: endMs,
          } as any);
        }}
        selectedTrackId={attachedMusic?.id}
      />

      <ModernPublishProgressModal
        isOpen={loading || uploadingImage}
        progress={uploadProgress > 0 ? uploadProgress : undefined}
        isDone={postSuccess}
        title="A publicar o teu post..."
        subtitle="A preparar e publicar o teu conteúdo para a comunidade."
      />
    </div>
  );
};
