import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import CommunityPublishStatus from './CommunityPublishStatus';

export interface ModernPublishProgressModalProps {
  isOpen: boolean;
  progress?: number;
  title?: string;
  subtitle?: string;
  isDone?: boolean;
}

export const ModernPublishProgressModal: React.FC<ModernPublishProgressModalProps> = ({
  isOpen,
  progress,
  subtitle,
  isDone = false,
}) => {
  const [displayProgress, setDisplayProgress] = useState(15);

  useEffect(() => {
    if (!isOpen) {
      setDisplayProgress(15);
      return;
    }

    if (isDone) {
      setDisplayProgress(100);
      return;
    }

    if (typeof progress === 'number' && Number.isFinite(progress)) {
      setDisplayProgress((prev) => Math.max(prev, Math.min(99, Math.round(progress))));
      return;
    }

    const interval = setInterval(() => {
      setDisplayProgress((prev) => {
        if (prev >= 99) return prev;
        const step = prev < 50 ? 6 : prev < 85 ? 3 : 1;
        return Math.min(99, prev + step);
      });
    }, 260);

    return () => clearInterval(interval);
  }, [isOpen, progress, isDone]);

  if (!isOpen) return null;

  const currentPct = isDone ? 100 : Math.max(5, Math.min(100, displayProgress));

  const modalContent = (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[9999] bg-white overflow-y-auto flex items-center justify-center"
      >
        <CommunityPublishStatus
          progress={currentPct}
          isProcessing={!isDone}
          description={isDone ? undefined : subtitle}
        />
      </motion.div>
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
