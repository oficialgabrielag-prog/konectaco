import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Pin, PinOff, X, Clock } from 'lucide-react';
import { useUI, useHideBottomNav } from '../context/UIContext';
import { d1Client } from '../lib/d1Client';
import {
  buildContentLinkUrl,
  invalidatePinnedCache,
  usePinnedFooterStatus,
} from '../lib/pinnedContent';
import { RealContentMediaPreview } from './RealContentMediaPreview';

interface PinToFooterModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetId: string;
  targetType: string;
  postData?: {
    title?: string;
    content?: string;
    description?: string;
    body?: string;
    image_url?: string | null;
    video_url?: string | null;
    thumbnail_url?: string | null;
  };
}

export const PinToFooterModal: React.FC<PinToFooterModalProps> = ({
  isOpen,
  onClose,
  targetId,
  targetType,
  postData
}) => {
  const { showToast } = useUI();
  useHideBottomNav('pin-to-footer', isOpen);
  const { isPinned, pinnedItem, linkUrl } = usePinnedFooterStatus(targetType, targetId);
  const [duration, setDuration] = useState<'24h' | '3d' | '7d' | '30d' | 'permanent'>('7d');
  const [priority, setPriority] = useState<number>(5);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !pinnedItem) return;
    if (typeof pinnedItem.priority === 'number') {
      setPriority(pinnedItem.priority);
    }
    if (!pinnedItem.expires_at) {
      setDuration('permanent');
      return;
    }
    const diffHours = (Date.parse(pinnedItem.expires_at) - Date.now()) / 3600000;
    if (diffHours <= 24) setDuration('24h');
    else if (diffHours <= 72) setDuration('3d');
    else if (diffHours <= 168) setDuration('7d');
    else setDuration('30d');
  }, [isOpen, pinnedItem]);

  if (!isOpen) return null;

  const handlePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

    try {
      const url = buildContentLinkUrl(targetType, targetId);
      const rawText = (
        postData?.title ||
        postData?.content ||
        postData?.description ||
        postData?.body ||
        pinnedItem?.title ||
        'Conteúdo em Destaque'
      ).trim();
      const title = rawText.length > 60 ? rawText.substring(0, 57) + '...' : rawText;
      const summary = (
        postData?.content ||
        postData?.description ||
        postData?.body ||
        pinnedItem?.summary ||
        'Publicação fixada no rodapé pela administração da plataforma.'
      ).trim();

      let expiresAt: string | null = null;
      const now = new Date();
      if (duration === '24h') {
        expiresAt = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
      } else if (duration === '3d') {
        expiresAt = new Date(now.getTime() + 3 * 24 * 3600 * 1000).toISOString();
      } else if (duration === '7d') {
        expiresAt = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
      } else if (duration === '30d') {
        expiresAt = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();
      }

      const res = await d1Client.platformNews.create({
        content_type: targetType,
        content_id: targetId,
        route: url,
        title,
        summary: summary.substring(0, 250),
        tag:
          targetType === 'reel'
            ? 'Reel em Destaque'
            : targetType === 'video'
              ? 'Vídeo em Destaque'
              : targetType === 'community'
                ? 'Comunidade em Destaque'
                : targetType === 'organization' || targetType === 'organization_post'
                  ? 'Organização em Destaque'
                  : targetType === 'book'
                    ? 'Obra em Destaque'
                    : targetType === 'writer'
                      ? 'Escritor em Destaque'
                      : 'Destaque Oficial',
        link_url: url,
        priority,
        starts_at: now.toISOString(),
        is_active: true,
        expires_at: expiresAt,
        image_url: postData?.image_url || postData?.thumbnail_url || null,
        thumbnail_url: postData?.thumbnail_url || postData?.image_url || null,
        video_url: postData?.video_url || null,
        author_name: (postData as any)?.author_name || (pinnedItem as any)?.author_name || null,
      });

      if (res?.item) {
        invalidatePinnedCache();
      }

      showToast(
        isPinned
          ? 'Prazo de fixação no rodapé atualizado!'
          : 'Conteúdo afixado no rodapé geral com sucesso!',
        'success'
      );
      onClose();
    } catch (err: any) {
      console.error('Erro ao afixar no rodapé:', err);
      showToast(err?.message || 'Erro ao afixar conteúdo no rodapé.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUnpin = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await d1Client.platformNews.unpinByUrl(linkUrl);
      invalidatePinnedCache();
      showToast('Conteúdo desafixado do rodapé com sucesso!', 'success');
      onClose();
    } catch (err: any) {
      console.error('Erro ao desafixar do rodapé:', err);
      showToast(err?.message || 'Erro ao desafixar conteúdo do rodapé.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-konecta-navy/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6 text-konecta-navy"
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Pin size={18} />
            </div>
            <h3 className="text-lg font-black">
              {isPinned ? 'Gerir Conteúdo Afixado' : 'Afixar no Rodapé Geral'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 flex items-center justify-center rounded-full text-gray-400 hover:text-konecta-navy hover:bg-gray-100 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handlePin} className="space-y-5">
          {(postData?.image_url ||
            postData?.video_url ||
            postData?.thumbnail_url ||
            pinnedItem?.image_url ||
            pinnedItem?.video_url ||
            pinnedItem?.thumbnail_url) && (
            <RealContentMediaPreview
              contentType={targetType}
              imageUrl={postData?.image_url || pinnedItem?.image_url}
              videoUrl={postData?.video_url || pinnedItem?.video_url}
              thumbnailUrl={postData?.thumbnail_url || pinnedItem?.thumbnail_url}
              title={postData?.title || pinnedItem?.title}
              variant="modal-preview"
            />
          )}

          <p className="text-xs text-gray-500 leading-relaxed">
            {isPinned
              ? 'Este conteúdo encontra-se atualmente afixado no rodapé geral da plataforma. Podes alterar o prazo ou desafixá-lo imediatamente.'
              : 'Esta publicação aparecerá em destaque no rodapé geral de toda a plataforma para todos os utilizadores durante o prazo selecionado.'}
          </p>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={14} className="text-konecta-gold" />
              <span>Prazo de Exibição</span>
            </label>
            <div className="grid grid-cols-1 gap-2">
              {[
                { id: '24h', label: '24 Horas (1 dia)' },
                { id: '3d', label: '3 Dias' },
                { id: '7d', label: '7 Dias (1 semana)' },
                { id: '30d', label: '30 Dias (1 mês)' },
                { id: 'permanent', label: 'Permanente (Sem expiração)' }
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition-all ${
                    duration === opt.id
                      ? 'border-konecta-navy bg-konecta-navy/[0.03] font-bold text-konecta-navy'
                      : 'border-gray-200 hover:border-gray-300 text-gray-600'
                  }`}
                >
                  <span className="text-xs">{opt.label}</span>
                  <input
                    type="radio"
                    name="pinDuration"
                    value={opt.id}
                    checked={duration === opt.id}
                    onChange={() => setDuration(opt.id as any)}
                    className="accent-konecta-navy"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-konecta-navy uppercase tracking-wider">
              Prioridade de Exibição
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { val: 0, label: 'Normal' },
                { val: 5, label: 'Destaque' },
                { val: 10, label: 'Máxima' }
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setPriority(p.val)}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    priority === p.val
                      ? 'border-konecta-navy bg-konecta-navy text-white'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
            {isPinned ? (
              <button
                type="button"
                disabled={loading}
                onClick={handleUnpin}
                className="min-h-[44px] px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <PinOff size={15} />
                <span>Desafixar</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 text-xs font-bold text-gray-500 hover:text-konecta-navy transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary min-h-[44px] px-5 text-xs inline-flex items-center gap-2"
              >
                <Pin size={15} />
                <span>
                  {loading
                    ? 'A guardar...'
                    : isPinned
                      ? 'Atualizar Prazo'
                      : 'Confirmar Fixação'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
