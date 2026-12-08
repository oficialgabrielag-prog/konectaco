import React from 'react';
import { useT } from '../context/LanguageContext';
import { X, ChevronRight, PenSquare, Lightbulb, BookOpen, Camera } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const CreateSheet = ({
  isOpen,
  onClose,
  onSelectAction
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelectAction: (action: string) => void;
}) => {
  const { t } = useT();

  const actions = [
    {
      id: 'post',
      title: t('create.post') || 'Publicação',
      desc: 'Partilha uma reflexão, notícia ou fotografia no Feed',
      Icon: PenSquare
    },
    {
      id: 'story',
      title: 'Publicar Story',
      desc: 'Partilha um momento efêmero com fotografia, texto ou música',
      Icon: Camera
    },
    {
      id: 'idea',
      title: t('create.idea') || 'Publicar Ideia',
      desc: 'Submete uma solução, projeto ou proposta de inovação',
      Icon: Lightbulb
    },
    {
      id: 'book',
      title: t('create.book') || 'Publicar Livro ou Conteúdo',
      desc: 'Partilha uma obra literária ou material educativo na Biblioteca',
      Icon: BookOpen
    }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            className="bg-white w-full max-w-xl rounded-t-2xl p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] border-t border-[#E4E6EB] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#E4E6EB] rounded-full mx-auto mb-4" />

            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#1C1E21]">
                {t('create.title') || 'Criar na KONECTA'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] flex items-center justify-center text-[#65676B] active:scale-90 transition-colors"
              >
                <X size={19} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {actions.map((item) => {
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="w-full text-left p-3.5 bg-[#F0F2F5]/70 hover:bg-[#E7F3FF] active:scale-[0.99] border border-[#E4E6EB] rounded-xl flex items-center gap-3.5 transition-colors group"
                    onClick={() => onSelectAction(item.id)}
                  >
                    <div className="w-11 h-11 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
                      <Icon size={21} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm text-[#1C1E21]">{item.title}</div>
                      <div className="text-xs text-[#65676B] mt-0.5 line-clamp-1">{item.desc}</div>
                    </div>
                    <ChevronRight size={18} className="text-[#65676B] shrink-0" />
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
