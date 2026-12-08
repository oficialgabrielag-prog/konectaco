import React, { useState, useRef, useEffect } from 'react';
import { useT } from '../context/LanguageContext';
import { useUI } from '../context/UIContext';
import { MoreVertical, Edit2, Trash2, Flag, Ban, Send, Copy, Pin, PinOff, Clock } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { d1Client } from '../lib/d1Client';
import { PinToFooterModal } from './PinToFooterModal';
import {
  buildContentLinkUrl,
  invalidatePinnedCache,
  usePinnedFooterStatus,
} from '../lib/pinnedContent';
import { getPublicAppUrl } from '../lib/share';

export const PinnedFooterIndicator: React.FC<{
  targetType: string;
  targetId: string;
  variant?: 'default' | 'overlay';
}> = ({ targetType, targetId, variant = 'default' }) => {
  const { isPinned } = usePinnedFooterStatus(targetType, targetId);
  if (!isPinned) return null;

  return (
    <span
      title="Conteúdo afixado no rodapé geral"
      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${
        variant === 'overlay'
          ? 'text-konecta-gold drop-shadow-sm'
          : 'text-amber-700'
      }`}
    >
      <Pin size={10} className="shrink-0" />
      <span>Afixado</span>
    </span>
  );
};

export const ContentMenu = ({ 
  targetId, 
  targetType, 
  isOwner,
  isAdmin,
  variant = 'default',
  menuPlacement = 'bottom',
  postData,
  onDelete, 
  onReport,
  onEdit,
  onBlock,
  onShare
}: { 
  targetId: string; 
  targetType: string; 
  isOwner: boolean;
  isAdmin?: boolean;
  variant?: 'default' | 'overlay';
  menuPlacement?: 'bottom' | 'top';
  postData?: {
    title?: string;
    content?: string;
    description?: string;
    body?: string;
    image_url?: string | null;
    video_url?: string | null;
    thumbnail_url?: string | null;
  };
  onDelete?: () => void; 
  onReport?: () => void;
  onEdit?: () => void;
  onBlock?: () => void;
  onShare: () => void;
}) => {
  const { t } = useT();
  const { showToast } = useUI();
  const [isOpen, setIsOpen] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const { isPinned, linkUrl } = usePinnedFooterStatus(targetType, targetId);

  const [isAdminUser, setIsAdminUser] = useState(() => Boolean(isAdmin));
  const [showPinModal, setShowPinModal] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const checkAdmin = async () => {
      if (isAdmin) {
        if (active) setIsAdminUser(true);
        return;
      }
      try {
        const adm = await d1Client.isAdmin();
        if (active) setIsAdminUser(Boolean(adm));
      } catch {
        if (active) setIsAdminUser(false);
      }
    };
    checkAdmin();
    return () => { active = false; };
  }, [isAdmin]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('touchstart', handleOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  const handleCopy = () => {
    const pathUrl = buildContentLinkUrl(targetType, targetId);
    const url = `${getPublicAppUrl()}${pathUrl}`;

    navigator.clipboard.writeText(url)
      .then(() => showToast('Link copiado com sucesso!', 'success'))
      .catch(() => showToast('Erro ao copiar link.', 'error'));
    setIsOpen(false);
  };

  const handleQuickUnpin = async () => {
    if (pinBusy) return;
    setPinBusy(true);
    try {
      await d1Client.platformNews.unpinByUrl(linkUrl);
      invalidatePinnedCache();
      showToast('Conteúdo desafixado do rodapé com sucesso!', 'success');
      setIsOpen(false);
    } catch (err: any) {
      console.error('Erro ao desafixar do rodapé:', err);
      showToast(err?.message || 'Erro ao desafixar conteúdo.', 'error');
    } finally {
      setPinBusy(false);
    }
  };

  const isOverlay = variant === 'overlay';

  return (
    <div className="relative" ref={menuRef}>
      <button 
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }} 
        aria-label="Opções"
        className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          isOverlay
            ? 'text-white bg-black/35 hover:bg-black/60 backdrop-blur-sm'
            : 'text-gray-500 hover:text-konecta-navy hover:bg-gray-100'
        }`}
      >
        <MoreVertical size={22} />
        {isPinned && (
          <span
            aria-label="Afixado no rodapé"
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-konecta-gold ring-2 ring-white"
          />
        )}
      </button>

      {isOpen && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className={`absolute right-0 bg-white shadow-xl border border-gray-100 rounded-2xl p-1.5 z-[60] w-56 animate-in fade-in zoom-in-95 duration-150 text-left ${
            menuPlacement === 'top' ? 'bottom-full mb-2' : 'top-full mt-1'
          }`}
        >
          {isOwner && onEdit && (
            <button 
              type="button"
              className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors" 
              onClick={() => { onEdit(); setIsOpen(false); }}
            >
              <Edit2 size={14} className="text-gray-400" />
              <span>{t('menu.edit')}</span>
            </button>
          )}

          {/* Admin Footer Pin / Unpin Options */}
          {isAdminUser && (
            isPinned ? (
              <>
                <button
                  type="button"
                  disabled={pinBusy}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors disabled:opacity-50"
                  onClick={handleQuickUnpin}
                >
                  <PinOff size={14} className="text-red-500 shrink-0" />
                  <span>{pinBusy ? 'A desafixar...' : 'Desafixar do Rodapé'}</span>
                </button>
                <button
                  type="button"
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-konecta-navy hover:bg-amber-50 rounded-xl transition-colors"
                  onClick={() => { setShowPinModal(true); setIsOpen(false); }}
                >
                  <Clock size={14} className="text-konecta-gold shrink-0" />
                  <span>Alterar Prazo no Rodapé</span>
                </button>
              </>
            ) : (
              <button 
                type="button"
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-konecta-navy hover:bg-amber-50 rounded-xl transition-colors" 
                onClick={() => { setShowPinModal(true); setIsOpen(false); }}
              >
                <Pin size={14} className="text-konecta-gold shrink-0" />
                <span>Afixar no Rodapé</span>
              </button>
            )
          )}

          {(isOwner || isAdminUser) && onDelete ? (
            <button 
              type="button"
              className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-colors" 
              onClick={() => { onDelete(); setIsOpen(false); }}
            >
              <Trash2 size={14} className="text-red-500" />
              <span>{t('menu.delete')}</span>
            </button>
          ) : null}

          {!isOwner && (
            <>
              {onReport && (
                <button 
                  type="button"
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors" 
                  onClick={() => { onReport(); setIsOpen(false); }}
                >
                  <Flag size={14} className="text-gray-400" />
                  <span>{t('menu.report')}</span>
                </button>
              )}
              {onBlock && (
                <button 
                  type="button"
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors" 
                  onClick={() => { onBlock(); setIsOpen(false); }}
                >
                  <Ban size={14} className="text-gray-400" />
                  <span>{t('menu.block')}</span>
                </button>
              )}
            </>
          )}

          <div className="h-px bg-gray-100 my-1" />

          <button 
            type="button"
            className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors" 
            onClick={() => { onShare(); setIsOpen(false); }}
          >
            <Send size={14} className="text-gray-400" />
            <span>Enviar</span>
          </button>
          <button 
            type="button"
            className="flex items-center gap-2.5 w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors" 
            onClick={handleCopy}
          >
            <Copy size={14} className="text-gray-400" />
            <span>{t('menu.copy')}</span>
          </button>
        </div>
      )}

      {showPinModal && (
        <PinToFooterModal
          isOpen={showPinModal}
          onClose={() => setShowPinModal(false)}
          targetId={targetId}
          targetType={targetType}
          postData={postData}
        />
      )}
    </div>
  );
};
